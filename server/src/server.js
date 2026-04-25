require("dotenv").config();
const http = require("http");
const app = require("./app");
const connectDB = require("./config/db");
const { initSocket } = require("./realtime/io");

const PORT = process.env.PORT || 5000;

connectDB();

// wrap Express in a plain HTTP server so Socket.IO can share the same port
const httpServer = http.createServer(app);

// attach Socket.IO (auth + rooms configured inside initSocket)
initSocket(httpServer);

httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT} (HTTP + Socket.IO)`);
});
