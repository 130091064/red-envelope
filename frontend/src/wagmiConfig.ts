import { createConfig, http } from "wagmi";
import { sepolia, mainnet } from "wagmi/chains";
import { injected } from "wagmi/connectors";

export const config = createConfig({
  chains: [sepolia, mainnet],
  connectors: [injected()],
  transports: {
    [sepolia.id]: http(import.meta.env.VITE_INFURA_SEPOLIA_URL), // 用默认 RPC（浏览器钱包自己会用当前网络）
    [mainnet.id]: http(),
  },
});
