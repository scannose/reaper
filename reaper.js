import fs from 'fs';
import https from 'https';
import io from "socket.io-client";


const write = (stream, data, i = 0) => {
  while (i < data.length && !stream.writableNeedDrain) {
    stream.write(JSON.stringify(data[i++]) + "\n");
  }

  if (i < data.length) {
    stream.once("drain", () => write(stream, data, i));
  }
};

const options = {
  hostname: 'artofproblemsolving.com',
  path: `/m/reaper/js/reaperjs.php?id=${process.env.GAME_ID || 106}`,
  headers: {
    cookie: [
      `platsessionid=${process.env.SESSION_ID}`
    ]
  }
};

// turns out that the fetch api is implemented in node.js v18+
// so i learned how to do basic http requests for nothing :(
const retrieveToken = async () => {
  if (!process.env.SESSION_ID) {
    console.log("NOTE: session id not set");
  }

  const token = await new Promise((resolve, reject) => {
    const req = https.request(options, res => {
      res.setEncoding('utf8');
      let data = "";
      res.on('data', chunk => {
        data += chunk.toString();
      });
      res.on('end', () => {
        try {
          resolve(data.match(/token = '[a-z]*/g)[0].substring(9));
        } catch (err) {
          reject(err);
        }
      });
    });

    req.on('error', (e) => {
      reject(e.message);
    });

    req.end();
  });

  return token;
};

const onConnect = socket => {
  retrieveToken().then(value => {
    socket.emit("userConfig", {token: value});
  }, reason => {
    console.log(`https request error: ${reason}`);
    if (!socket.disconnected) setTimeout(onConnect, 10000, socket);
  });
};

const connect = () => {
  console.log(`attempting connect at ${Date()}`)
  const socket = io.connect("https://reaper.artofproblemsolving.com:443", {reconnect: false, reconnection: false});
  const stream = fs.createWriteStream("./log.txt", {
    flags: "a",
  });
  socket.on("connect", () => onConnect(socket));
  socket.on("time", (delta, nextReap, mode) => {
    console.log(["time", delta, nextReap, mode]);
    write(stream, [["time", delta, nextReap, mode]]);
  });
  socket.on("connect_error", error => {
    console.log(`socket connection error: ${error.message}`);
    setTimeout(connect, 10000);
    socket.disconnect();
    stream.close();
  });
  socket.on("disconnect", () => {
    console.log("socket disconnected");
    setTimeout(connect, 10000);
    socket.disconnect();
    stream.close();
  });
};

connect();