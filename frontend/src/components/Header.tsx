import React from "react";
import {
  useConnect,
  useConnectors,
  useDisconnect,
  useConnection,
  useEnsName,
  useEnsAvatar,
  useSwitchChain,
  useChainId,
} from "wagmi";
import { mainnet, sepolia } from "wagmi/chains";

const shorten = (addr?: string) =>
  addr ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : "";

export const Header: React.FC = () => {
  const { connect } = useConnect();
  const connectors = useConnectors();
  const { disconnect } = useDisconnect();
  const { address, isConnected } = useConnection();
  const { data: ensName } = useEnsName({ address, chainId: mainnet.id });
  const { data: ensAvatar } = useEnsAvatar({ name: ensName!, chainId: mainnet.id });
  const chainId = useChainId();
  const { chains, switchChainAsync } = useSwitchChain();
  const [chainMenuOpen, setChainMenuOpen] = React.useState(false);
  const chainDropdownRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!chainDropdownRef.current?.contains(e.target as Node)) {
        setChainMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <header
      style={{
        padding: "18px 32px",
        borderBottom: "1px solid rgba(255,255,255,0.06)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        background:
          "linear-gradient(125deg, rgba(15,23,42,0.92), rgba(2,6,23,0.85))",
        backdropFilter: "blur(10px)",
        boxShadow: "0 8px 30px rgba(2,6,23,0.6)",
        position: "sticky",
        top: 0,
        zIndex: 10,
      }}
    >
      <div
        style={{
          fontWeight: 700,
          fontSize: 20,
          letterSpacing: 0.5,
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span
          style={{
            width: 12,
            height: 12,
            borderRadius: "999px",
            background:
              "radial-gradient(circle at 30% 30%, #fdf2f8, #fb7185, #991b1b)",
            boxShadow: "0 0 10px rgba(248,113,113,0.6)",
          }}
        />
        链上抢红包系统
      </div>

      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        {/* 切换链 */}
        <div
          ref={chainDropdownRef}
          style={{
            position: "relative",
            borderRadius: 18,
            background:
              "linear-gradient(120deg, rgba(15,23,42,0.9), rgba(30,58,138,0.85))",
            boxShadow: "0 10px 25px rgba(15,23,42,0.55)",
            border: "1px solid rgba(255,255,255,0.35)",
            minWidth: 190,
          }}
        >
          <button
            type="button"
            onClick={() => setChainMenuOpen((o) => !o)}
            style={{
              width: "100%",
              padding: "14px 40px 14px 20px",
              borderRadius: 18,
              border: "none",
              background: "transparent",
              color: "#f8fafc",
              fontWeight: 700,
              fontSize: 15,
              textAlign: "left",
              cursor: "pointer",
            }}
          >
            {chains.find((c) => c.id === chainId)?.name}
            <span style={{ float: "right", fontSize: 12, color: "#cbd5f5" }}>
              {chainMenuOpen ? "▲" : "▼"}
            </span>
          </button>
          {chainMenuOpen && (
            <div
              style={{
                position: "absolute",
                top: "calc(100% + 8px)",
                left: 0,
                right: 0,
                background: "rgba(2,6,23,0.92)",
                borderRadius: 14,
                border: "1px solid rgba(255,255,255,0.25)",
                boxShadow: "0 18px 40px rgba(2,6,23,0.65)",
                zIndex: 20,
                padding: 4,
              }}
            >
              {chains.map((c) => (
                <button
                  key={c.id}
                  onClick={async () => {
                    try {
                      await switchChainAsync({ chainId: c.id });
                      setChainMenuOpen(false);
                    } catch (err) {
                      console.error(err);
                    }
                  }}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "10px 14px",
                    borderRadius: 10,
                    border: "none",
                    background:
                      c.id === chainId
                        ? "linear-gradient(120deg, rgba(59,130,246,0.4), rgba(132,204,22,0.25))"
                        : "transparent",
                    color: "#f8fafc",
                    fontWeight: 500,
                    fontSize: 14,
                    cursor: "pointer",
                    lineHeight: 1.4,
                    marginBottom: 4,
                  }}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {isConnected ? (
          <>
            {ensAvatar && (
              <img
                src={ensAvatar}
                alt="avatar"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: "50%",
                  border: "2px solid rgba(248,113,113,0.8)",
                }}
              />
            )}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "10px 16px",
                borderRadius: 16,
                background:
                  "linear-gradient(120deg, rgba(248,113,113,0.35), rgba(14,165,233,0.25))",
                border: "1px solid rgba(248,113,113,0.45)",
                fontSize: 14,
                fontWeight: 600,
                color: "#fefce8",
                boxShadow: "0 4px 15px rgba(248,113,113,0.35)",
                whiteSpace: "nowrap",
              }}
            >
              {ensName ? `${ensName} (${shorten(address)})` : shorten(address)}
            </div>
            <button
              onClick={() => disconnect()}
              style={{
                padding: "8px 16px",
                borderRadius: 999,
                border: "1px solid rgba(248,250,252,0.4)",
                background: "transparent",
                color: "#e2e8f0",
                fontSize: 13,
                textTransform: "uppercase",
                letterSpacing: 0.5,
                cursor: "pointer",
              }}
            >
              断开连接
            </button>
          </>
        ) : (
          <>
            {connectors.map((connector) => (
              <button
                key={connector.uid}
                onClick={() => connect({ connector })}
                style={{
                  padding: "8px 16px",
                  borderRadius: 14,
                  border: "1px solid rgba(248,250,252,0.3)",
                  background:
                    "linear-gradient(120deg, rgba(248,113,113,0.85), rgba(59,130,246,0.85))",
                  color: "#f8fafc",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  boxShadow: "0 10px 25px rgba(15,23,42,0.4)",
                }}
              >
                连接 {connector.name}
              </button>
            ))}
          </>
        )}
      </div>
    </header>
  );
};
