@echo off
rem 预览服务器启动脚本（浏览器 MCP 泵帧实测用，端口 5199）
cd /d "%~dp0"
npm run dev -- --port 5199 --strictPort
