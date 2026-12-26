# CloudClipboard

一个部署在 GitHub Pages 的跨设备共享文本剪贴板。前端使用原生 HTML/CSS/JavaScript，数据存储在 Supabase。

## 功能

- 输入、粘贴、保存文字和代码
- 云端历史记录、复制、回填编辑框、单条删除、清空
- 多设备共享同一空间
- 每 4 秒自动检查更新（近实时轮询）
- 搜索记录、深色/浅色模式、移动端适配
- 分享链接使用 URL fragment 携带共享凭据

## 1. 创建 Supabase 项目

1. 在 https://supabase.com 创建项目。
2. 打开 Project Settings -> API。
3. 复制 Project URL 和 anon/public key（新界面可能称 publishable key）。
4. 不要使用 `service_role` / `secret` key。

## 2. 初始化数据库

1. 打开 Supabase -> SQL Editor -> New query。
2. 打开仓库中的 `supabase.sql`。
3. 生成一个随机 UUID 作为 `board_id`，生成至少 32 字节随机字符串作为 `access_key`。
4. 将 SQL 中示例 UUID 和 `CHANGE_THIS_TO_A_LONG_RANDOM_SECRET` 替换为你的值。
5. 执行 SQL。

生成随机 access_key 的方法：在浏览器开发者工具 Console 执行：

```js
Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2,'0')).join('')
```

UUID 可执行：

```js
crypto.randomUUID()
```

## 3. 配置前端

编辑 `js/config.js`：

- `supabaseUrl`：Supabase Project URL
- `supabaseAnonKey`：anon/public 或 publishable key
- `boardId`：刚才插入的 UUID
- `accessKey`：保持空字符串，不要把共享密钥提交到公开仓库

首次打开网站时，在网址末尾手动添加共享链接片段：

```text
https://你的用户名.github.io/仓库名/#board=你的UUID&key=你的随机密钥
```

也可以先在浏览器地址栏打开这个链接。页面加载成功后，使用右上角“分享空间”复制后续使用的链接。

提交并推送到 GitHub。Supabase anon/public key 本来就是公开客户端 key；共享密钥只通过 URL fragment 交给浏览器，不写进公开仓库。

## 4. 发布到 GitHub Pages

1. 将整个目录上传到 GitHub 仓库根目录。
2. 打开仓库 Settings -> Pages。
3. Build and deployment 选择 `Deploy from a branch`。
4. Branch 选择 `main`，目录选择 `/(root)`，保存。
5. 等待 GitHub Pages 部署完成，打开生成的网址。

## 5. 跨设备使用

在网站右上角点击“分享空间”，复制链接，在手机、平板或另一台电脑打开即可。分享链接包含访问密钥，持有链接的人可以查看、添加和删除内容。不要把它公开发布。

## 安全说明

- 这是“持有共享链接即可访问”的共享空间，不是个人私密云盘。
- 分享链接中的密钥放在 URL fragment（`#` 后面），通常不会随 HTTP 请求发送给网站服务器，但仍可能被使用者复制、截图或转发。
- 请勿存储密码、验证码、个人身份信息或其他敏感内容。
- 不要把 Supabase service_role key 放进前端。
- SQL 使用 SECURITY DEFINER RPC，并撤销客户端对底层表的直接权限；请勿删除这些权限设置。
- 生产使用建议增加速率限制、内容大小限制和定期备份。
- 当前同步方式为每 4 秒轮询，不是 Supabase Realtime 推送；如需即时推送，可后续升级。

## 文件结构

```text
CloudClipboard/
├── index.html
├── css/style.css
├── js/config.js
├── js/app.js
├── supabase.sql
└── README.md
```
