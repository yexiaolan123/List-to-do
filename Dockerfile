FROM node:20-alpine

WORKDIR /app

# 复制 package.json 并安装依赖
COPY package*.json ./
RUN npm install --production

# 复制所有项目文件
COPY . .

# 暴露端口
EXPOSE 3456

# 启动应用
CMD ["node", "server.js"]
