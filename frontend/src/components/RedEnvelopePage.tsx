import React, { useState } from "react";
import {
  useConnection,
  useReadContract,
  useWriteContract,
  useWaitForTransactionReceipt,
  useWatchContractEvent,
} from "wagmi";
import { parseEther } from "viem";
import { redEnvelopeAbi } from "../contracts/redEnvelopeAbi";

const RED_ENVELOPE_ADDRESS = import.meta.env
  .VITE_CONTRACT_ADDRESS as `0x${string}`;

type EnvelopeInfo = {
  creator: `0x${string}`;
  totalAmount: bigint;
  remainingAmount: bigint;
  totalShares: bigint;
  claimedShares: bigint;
  expiresAt: bigint;
  canceled: boolean;
};

const formatEth = (v?: bigint) =>
  v !== undefined ? `${Number(v) / 1e18} ETH` : "-";

const formatTime = (ts?: bigint) => {
  if (!ts) return "-";
  const date = new Date(Number(ts) * 1000);
  return date.toLocaleString();
};

export const RedEnvelopePage: React.FC = () => {
  const { address, isConnected } = useConnection();
  const [createAmount, setCreateAmount] = useState("");
  const [createShares, setCreateShares] = useState(3);
  const [durationMinutes, setDurationMinutes] = useState(10);

  const [viewId, setViewId] = useState("");
  const [claimId, setClaimId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  React.useEffect(() => {
    if (!isConnected) {
      setViewId("");
      setClaimId("");
      setMessage(null);
    }
  }, [isConnected]);

  // 写合约
  const {
    writeContract,
    data: txHash,
    isPending: isWriting,
    error: writeError,
    reset: resetWrite,
  } = useWriteContract();

  // 等待交易上链
  const { isLoading: isWaiting, isSuccess } = useWaitForTransactionReceipt({
    hash: txHash,
  });

  // 读红包信息
  const viewIdNumber = viewId === "" ? null : Number(viewId);
  const claimIdNumber = claimId === "" ? null : Number(claimId);
  const { data: envelopeRaw, refetch: refetchEnvelope } = useReadContract({
    abi: redEnvelopeAbi,
    address: RED_ENVELOPE_ADDRESS,
    functionName: "getEnvelope",
    args: [viewIdNumber !== null ? BigInt(viewIdNumber) : 0n],
    query: {
      enabled: viewIdNumber !== null,
    },
  }) as { data: EnvelopeInfo | undefined; refetch: () => void };
  const hasEnvelopeData =
    viewIdNumber !== null &&
    !!envelopeRaw &&
    (envelopeRaw.totalShares > 0n || envelopeRaw.totalAmount > 0n);
  const isCreator =
    !!address &&
    !!envelopeRaw &&
    envelopeRaw.creator.toLowerCase() === address.toLowerCase();
  const isExpired =
    !!envelopeRaw && Date.now() / 1000 > Number(envelopeRaw.expiresAt);
  const canRefund =
    !!envelopeRaw &&
    isCreator &&
    !envelopeRaw.canceled &&
    envelopeRaw.remainingAmount > 0n &&
    isExpired &&
    isConnected;
  const envelopeStatus = envelopeRaw
    ? envelopeRaw.canceled
      ? "已退回"
      : envelopeRaw.remainingAmount === 0n
      ? "已抢完"
      : isExpired
      ? "已过期"
      : "进行中"
    : "-";
  const shareSuffix = envelopeRaw?.canceled
    ? "（剩余份额已退回）"
    : envelopeRaw?.remainingAmount === 0n
    ? "（已抢完）"
    : "";

  // 监听事件：EnvelopeClaimed / Finished / Refunded
  useWatchContractEvent({
    abi: redEnvelopeAbi,
    address: RED_ENVELOPE_ADDRESS,
    eventName: "EnvelopeClaimed",
    onLogs(logs) {
      const log = logs[0];
      const { args } = log;
      if (!args) return;
      if (address && args.claimer?.toLowerCase() === address.toLowerCase()) {
        setMessage(
          `🎉 抢到 ${Number(args.amount) / 1e18} ETH（红包 #${args.id}）`
        );
      } else {
        setMessage(`有人抢了红包 #${args.id}`);
      }
      refetchEnvelope();
    },
  });

  useWatchContractEvent({
    abi: redEnvelopeAbi,
    address: RED_ENVELOPE_ADDRESS,
    eventName: "EnvelopeFinished",
    onLogs(logs) {
      const { args } = logs[0];
      setMessage(`🎁 红包 #${args?.id} 已经被全部抢完啦`);
      refetchEnvelope();
    },
  });

  useWatchContractEvent({
    abi: redEnvelopeAbi,
    address: RED_ENVELOPE_ADDRESS,
    eventName: "EnvelopeRefunded",
    onLogs(logs) {
      const { args } = logs[0];
      if (address && args?.creator?.toLowerCase() === address.toLowerCase()) {
        setMessage(
          `🔙 你已经退回红包 #${args?.id} 的剩余金额 ${
            Number(args?.amount || 0n) / 1e18
          } ETH`
        );
      }
      refetchEnvelope();
    },
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createAmount || !createShares || !durationMinutes) return;

    try {
      setMessage(null);
      resetWrite();
      await writeContract({
        abi: redEnvelopeAbi,
        address: RED_ENVELOPE_ADDRESS,
        functionName: "createEnvelope",
        args: [BigInt(createShares), BigInt(durationMinutes * 60)],
        value: parseEther(createAmount),
      });
    } catch (err: any) {
      console.error(err);
      setMessage(err?.shortMessage || err?.message || "创建红包失败");
    }
  };

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (claimIdNumber === null) {
      setMessage("⚠️ 请输入要抢的红包编号");
      return;
    }
    try {
      setMessage(null);
      resetWrite();
      await writeContract({
        abi: redEnvelopeAbi,
        address: RED_ENVELOPE_ADDRESS,
        functionName: "claim",
        args: [BigInt(claimIdNumber)],
      });
    } catch (err: any) {
      console.error(err);
      const msg: string = err?.shortMessage || err?.message || "抢红包失败";
      if (msg.includes("AlreadyClaimed")) {
        setMessage("⚠️ 你已经抢过这个红包了");
      } else if (msg.includes("NoSharesLeft")) {
        setMessage("⚠️ 红包已经抢完啦");
      } else if (msg.includes("EnvelopeExpired")) {
        setMessage("⚠️ 红包已经过期");
      } else {
        setMessage(msg);
      }
    }
  };

  const handleRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (viewIdNumber === null) {
      setMessage("⚠️ 请输入要退回的红包编号");
      return;
    }
    try {
      setMessage(null);
      resetWrite();
      await writeContract({
        abi: redEnvelopeAbi,
        address: RED_ENVELOPE_ADDRESS,
        functionName: "refund",
        args: [BigInt(viewIdNumber)],
      });
    } catch (err: any) {
      console.error(err);
      const msg: string = err?.shortMessage || err?.message || "退回失败";
      if (msg.includes("EnvelopeExpired")) {
        setMessage("⚠️ 红包尚未过期，暂时无法退回剩余金额");
      } else if (msg.includes("NothingToRefund")) {
        setMessage("⚠️ 没有剩余金额可以退回");
      } else if (msg.includes("NotCreator")) {
        setMessage("⚠️ 只有红包创建者才能退回剩余金额");
      } else {
        setMessage(msg);
      }
    }
  };

  return (
    <main
      style={{
        flex: 1,
        width: "min(1100px, calc(100% - 48px))",
        margin: "12px auto 24px",
        padding: "24px 28px",
        background:
          "linear-gradient(135deg, rgba(15,23,42,0.92) 0%, rgba(2,6,23,0.88) 70%)",
        border: "1px solid rgba(148,163,184,0.2)",
        borderRadius: 16,
        boxShadow: "0 30px 80px rgba(2,6,23,0.65)",
        color: "#f8fafc",
        display: "grid",
        gridTemplateColumns: "1.1fr 0.9fr",
        gap: 20,
      }}
    >
      {/* 左侧：发红包 + 抢红包 表单 */}
      <section style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <h2 style={{ fontSize: 19, fontWeight: 600, margin: 0 }}>发红包</h2>
        <form
          onSubmit={handleCreate}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 12,
            padding: 18,
            background: "rgba(15,23,42,0.65)",
            borderRadius: 12,
            border: "1px solid rgba(148,163,184,0.2)",
            boxShadow: "0 15px 25px rgba(2,6,23,0.45)",
          }}
        >
          <label style={labelStyle}>
            金额 (ETH)
            <input
              type="number"
              step="0.001"
              min="0"
              value={createAmount}
              onChange={(e) => setCreateAmount(e.target.value)}
              style={fieldStyle}
            />
          </label>
          <label style={labelStyle}>
            份数
            <input
              type="number"
              min={1}
              value={createShares}
              onChange={(e) => setCreateShares(Number(e.target.value))}
              style={fieldStyle}
            />
          </label>
          <label style={labelStyle}>
            有效期（分钟）
            <input
              type="number"
              min={1}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              style={fieldStyle}
            />
          </label>
          <button
            disabled={!isConnected || isWriting || isWaiting}
            type="submit"
            style={primaryButtonStyle}
          >
            {isWriting ? "提交交易中..." : isWaiting ? "等待上链..." : "发红包"}
          </button>
          {writeError && !isWaiting && (
            <div style={{ color: "#b91c1c", fontSize: 13 }}>
              {writeError.shortMessage || writeError.message}
            </div>
          )}
          {isSuccess && (
            <div style={{ color: "#16a34a", fontSize: 13 }}>
              交易已上链，可以在事件列表 / 区块浏览器中查看。
            </div>
          )}
        </form>

        <h2 style={{ fontSize: 19, fontWeight: 600, margin: "4px 0 0" }}>
          抢红包
        </h2>
        <form
          onSubmit={handleClaim}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 12,
            padding: 18,
            background: "rgba(15,23,42,0.65)",
            borderRadius: 12,
            border: "1px solid rgba(148,163,184,0.2)",
            boxShadow: "0 15px 25px rgba(2,6,23,0.45)",
          }}
        >
          <label style={labelStyle}>
            红包编号 (id)
            <input
              type="number"
              min={0}
              placeholder="请输入要抢的红包编号"
              value={claimId}
              onChange={(e) => setClaimId(e.target.value)}
              style={fieldStyle}
            />
          </label>
          <button
            disabled={!isConnected || isWriting || isWaiting}
            type="submit"
            style={primaryButtonStyle}
          >
            {isWriting ? "提交交易中..." : isWaiting ? "等待上链..." : "抢红包"}
          </button>
        </form>
      </section>

      {/* 右侧：红包详情 & 状态 */}
      <section
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <h2 style={{ fontSize: 19, fontWeight: 600, margin: 0 }}>
          红包详情 / 状态
        </h2>
        <div
          style={{
            padding: 16,
            background: "rgba(15,23,42,0.65)",
            borderRadius: 12,
            display: "flex",
            flexDirection: "column",
            gap: 12,
            border: "1px solid rgba(148,163,184,0.2)",
            boxShadow: "0 15px 25px rgba(2,6,23,0.45)",
          }}
        >
          <label style={labelStyle}>
            红包编号 (id)
            <input
              type="number"
              min={0}
              placeholder="输入红包编号后查看详情"
              value={viewId}
              onChange={(e) => setViewId(e.target.value)}
              style={fieldStyle}
            />
          </label>
          <button
            type="button"
            onClick={() => refetchEnvelope()}
            disabled={viewIdNumber === null}
            style={{
              ...secondaryButtonStyle,
              alignSelf: "flex-start",
              marginTop: 4,
              opacity: viewIdNumber === null ? 0.6 : 1,
              cursor: viewIdNumber === null ? "not-allowed" : "pointer",
            }}
          >
            刷新信息
          </button>

          {hasEnvelopeData ? (
            <div
              style={{
                marginTop: 8,
                fontSize: 14,
                display: "grid",
                gap: 6,
              }}
            >
              <div>创建者：{envelopeRaw?.creator}</div>
              <div>总金额：{formatEth(envelopeRaw?.totalAmount)}</div>
              <div>剩余金额：{formatEth(envelopeRaw?.remainingAmount)}</div>
              <div>
                份数：{String(envelopeRaw?.claimedShares || 0n)}/
                {String(envelopeRaw?.totalShares || 0n)}{" "}
                {shareSuffix && (
                  <span style={{ color: "#f472b6" }}>{shareSuffix}</span>
                )}
              </div>
              <div>过期时间：{formatTime(envelopeRaw?.expiresAt)}</div>
              <div>
                状态：{envelopeStatus}
              </div>
              {isCreator && envelopeRaw && (
                <>
                  <button
                    type="button"
                    onClick={handleRefund}
                    disabled={!canRefund || isWriting || isWaiting}
                    style={{
                      ...secondaryButtonStyle,
                      marginTop: 8,
                      opacity: canRefund ? 1 : 0.6,
                      cursor: canRefund ? "pointer" : "not-allowed",
                    }}
                  >
                    过期后退回剩余金额
                  </button>
                  {!isExpired && (
                    <div style={{ fontSize: 12, color: "#fbbf24" }}>
                      红包尚未过期，需在 {formatTime(envelopeRaw.expiresAt)} 之后才能退回。
                    </div>
                  )}
                  {envelopeRaw.remainingAmount === 0n && (
                    <div style={{ fontSize: 12, color: "#94a3b8" }}>
                      没有剩余金额可退回。
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div style={{ fontSize: 13, color: "#94a3b8" }}>
              暂无数据，请选择红包编号并点击“刷新信息”
            </div>
          )}
        </div>

        {message && (
          <div
            style={{
              marginTop: 8,
              padding: "12px 14px",
              borderRadius: 12,
              background:
                "linear-gradient(120deg, rgba(14,165,233,0.2), rgba(99,102,241,0.25))",
              border: "1px solid rgba(125,211,252,0.45)",
              fontSize: 14,
              boxShadow: "0 8px 18px rgba(14,165,233,0.3)",
            }}
          >
            {message}
          </div>
        )}
      </section>
    </main>
  );
};

const fieldStyle: React.CSSProperties = {
  width: "100%",
  marginTop: 4,
  padding: "10px 12px",
  borderRadius: 10,
  border: "1px solid rgba(148,163,184,0.3)",
  background: "rgba(15,23,42,0.6)",
  color: "#e2e8f0",
  fontSize: 14,
  boxSizing: "border-box",
  display: "block",
};

const primaryButtonStyle: React.CSSProperties = {
  marginTop: 8,
  padding: "12px 16px",
  borderRadius: 14,
  border: "none",
  background:
    "linear-gradient(120deg, rgba(248,113,113,1) 0%, rgba(245,158,11,1) 45%, rgba(56,189,248,1) 100%)",
  color: "#fff",
  fontWeight: 600,
  cursor: "pointer",
  letterSpacing: 0.3,
  boxShadow: "0 18px 35px rgba(251,146,60,0.35)",
};

const secondaryButtonStyle: React.CSSProperties = {
  padding: "10px 14px",
  borderRadius: 999,
  border: "1px solid rgba(148,163,184,0.4)",
  background: "rgba(15,23,42,0.4)",
  color: "#e2e8f0",
  fontSize: 13,
  cursor: "pointer",
  fontWeight: 500,
};

const labelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  width: "100%",
  gap: 6,
  fontSize: 14,
};
