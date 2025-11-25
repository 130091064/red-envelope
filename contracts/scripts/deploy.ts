import { network } from "hardhat";

async function main() {
  // 这里不传参数，直接连接到命令行指定的 network（我们会用 --network ganache）
  const { viem } = await network.connect();
  console.log("Deploying RedEnvelope to Hardhat");

  // 部署合约（名字要跟 RedEnvelope.sol 里的合约名一致）
  const redEnvelope = await viem.deployContract("RedEnvelope");

  console.log("RedEnvelope deployed to:", redEnvelope.address);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
