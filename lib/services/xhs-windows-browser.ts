import { execFile } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const chromeConnectionHelp = "请在已打开的 Chrome 地址栏输入 chrome://inspect/#remote-debugging，开启远程调试，然后返回 MxPage 重试。Chrome 弹出连接请求时请选择允许。";

export async function readOpenChromeEndpoint() {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) throw new Error(chromeConnectionHelp);
  const portFile = path.join(localAppData, "Google", "Chrome", "User Data", "DevToolsActivePort");
  const content = await readFile(portFile, "utf8").catch(() => "");
  const [port, socketPath] = content.trim().split(/\r?\n/);
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535 || !/^\/devtools\/browser\/[\da-f-]+$/i.test(socketPath ?? "")) {
    throw new Error(chromeConnectionHelp);
  }
  return `ws://127.0.0.1:${port}${socketPath}`;
}

async function registryValue(key: string, value: string[]) {
  const registryTool = path.win32.join(process.env.SystemRoot || "C:/Windows", "System32", "reg.exe");
  const { stdout } = await run(registryTool, ["query", key, ...value], { windowsHide: true, timeout: 5000 });
  return stdout.match(/\bREG_(?:EXPAND_)?SZ[ \t]+([^\r\n]+)/)?.[1].trim();
}

export async function resolveWindowsXhsBrowser() {
  const choice = await registryValue(
    "HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice",
    ["/v", "ProgId"],
  ).catch(() => undefined);
  if (!choice || !/^[\w.-]+$/.test(choice)) {
    throw new Error("无法读取 Windows 默认浏览器。请在系统设置中选择 Chrome、Edge 或 Chromium 后再试。");
  }

  const command = await registryValue(`HKCR\\${choice}\\shell\\open\\command`, ["/ve"]).catch(() => undefined);
  const executable = command?.match(/^(?:"([^"]+\.exe)"|([^"]+?\.exe))(?:\s|$)/i);
  const executablePath = (executable?.[1] ?? executable?.[2] ?? "")
    .replace(/%([^%]+)%/g, (variable, name: string) => process.env[name] ?? variable);
  const name = path.win32.basename(executablePath).toLowerCase();
  if (!path.win32.isAbsolute(executablePath) || !["chrome.exe", "msedge.exe", "chromium.exe"].includes(name)) {
    throw new Error("当前 Windows 默认浏览器不支持自动填稿。请将 Chrome、Edge 或 Chromium 设为默认，或用系统浏览器手动发布。");
  }
  await access(executablePath).catch(() => {
    throw new Error("找不到 Windows 默认浏览器的程序。请检查系统默认应用设置后再试。");
  });
  return { executablePath, profile: name === "chrome.exe" ? "browser-profile" : `browser-profile-${name.slice(0, -4)}` };
}
