# ClaudeHub 5 分钟上线指南

## 1. 本地运行
```powershell
npm.cmd install
npm.cmd run dev
```

## 2. 配置 Telegram 实时订单提醒（可选，强烈推荐）
在 Vercel 环境变量（或本地 `.env.local`）中配置以下两项，一有新卖家上架、买家锁 U 下单、或发起争议，会立刻推送到你的 Telegram：
```env
TELEGRAM_BOT_TOKEN=你的BotToken（找 @BotFather 申请）
TELEGRAM_CHAT_ID=你的ChatID（找 @userinfobot 获取）
```

## 3. 免费部署到 Vercel
1. 在 GitHub 新建私有仓库（例如 `claudehub-mvp`）。
2. 在本目录执行：
   ```powershell
   git init
   git add .
   git commit -m "init ClaudeHub MVP"
   git branch -M main
   git remote add origin https://github.com/你的用户名/claudehub-mvp.git
   git push -u origin main
   ```
3. 登录 https://vercel.com → **Add New Project** → 导入 `claudehub-mvp` → 填入上面的环境变量（可选）→ 点击 **Deploy**。

## 4. 部署 USDT 担保智能合约（BSC / Polygon）
1. 打开 https://remix.ethereum.org ，新建文件并粘贴 `contracts/AIAccountEscrow.sol`。
2. 编译器选择 `0.8.20` 编译（Remix 会自动拉取 OpenZeppelin 安全库）。
3. 连接 MetaMask，先切到 **BSC Testnet / Polygon Amoy** 测试；确认无误后切到主网部署，构造函数参数：
   - `_usdt`：主网 USDT 合约地址
     - BSC 主网 USDT: `0x55d398326f99059fF775485246999027B3197955`
     - Polygon 主网 USDT: `0xc2132D05D31c914a87C6611C10748AEb04B58e8F`
   - `_feeRecipient`：你用来收 5% 平台手续费的冷钱包地址。
