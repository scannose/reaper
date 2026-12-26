import fs from 'fs';
import https from 'https';
import io from "socket.io-client";

const modlist = {
  "doubleReap": "double reap",
  "tripleReap": "triple reap",
  "quadrupleReap": "quadruple reap",
  "quintupleReap": "quintuple reap",
  "octupleReap": "octuple reap",
  "hexReap" : "hexadecimal",
  "deluxeReap": "deluxe reap",
  "halfReap": "half reap",
  "snipeBounty": "snipe bounty",

  "ghostReap": "ghost reap",
  "wispReap": "wisp reap",
  "poltergeistReap": "poltergeist reap",
  "phantomReap": "phantom reap",

  "coupon": "coupon",
  "freeReap": "free reap",
  "creditCard": "credit card",
  "alarmClock": "alarm clock",
  "pocketWatch": "a pocket watch",
  "sturdyPocketWatch": "sturdy pocket watch",
  "brokenPocketWatch": "broken pocket watch",
  "receipt": "receipt",
  "weakLuckyCharm": "weak lucky charm",
  "luckyCharm": "a lucky charm",
  "strongLuckyCharm": "strong lucky charm",
  "wirecutter": "wire cutter",
  "paperclip": "paperclip",
  "raffleTicket": "a raffle ticket",
  "goldenRaffleTicket": "golden raffle ticket",
  "passport": "passport",
  "blankInvitation": "blank invitation",

  "jackpotAdded": "also added to the",
  "jackpotWon": "won the pot",
  "sniped": "you got sniped",
  "receiptUse": "refunded",
  "paperclipUse": "set aside",
  "tripwireUse": "hit a trip wire",

  "streak": "includes streak bonus",
  "powerStreak": "power streak bonus",
  "superStreak": "super streak bonus",
  "megaStreak": "mega streak bonus",

  "baubleOrnament": "bauble ornament",
  "bellOrnament": "bell ornament",
  "mittenOrnament": "mitten ornament",
  "snowflakeOrnament": "snowflake ornament",
  "snowmanOrnament": "snowman ornament",
  "owlOrnament": "owl ornament",

  "stocking": "stocking",
  "gift": "gift",
  "snowball": "snowball",
  "milkAndCookies": "milk and cookies",
  "coal": "coal"
};

const detectMods = (msg, special) => {
  const mods = [];
  if (msg.includes("data-alarm-clock")) mods.push("alarmClockUse");
  if (msg.includes("data-credit-card")) mods.push("creditCardUse");

  const msglc = msg.toLowerCase().replaceAll(/<[^<>]*>/g, "");

  for (const [key, value] of Object.entries(modlist)) {
    if (msglc.includs(value)) {
      mods.push(key);
    }
  }

  if (msglc.match(/\+[0-9]+/g)) mods.push("bonusReap");
  if (msglc.match(/\-[0-9]+/g)) mods.push("penaltyReap");
  if (msglc.match(/(and( acquired)?( got)|,) a trip wire/g)) mods.push("tripwire");

  if (special && special.type == "raffleTicketUse") mods.push("raffleTicketUse");
  if (special && special.type == "passportDefect") mods.push("passportDefect");
  if (special && special.type == "luckyCharmUse") mods.push("luckyCharmUse");

  return mods;
};

const compareReaps = (reap1, reap2) => {
  if (reap1[1] == reap2[1]) return reap1[4].length < reap2[4].length;
  return reap1[1] < reap2[1];
};

const write = (stream, data, i = 0) => {
  while (i < data.length && !stream.writableNeedDrain) {
    stream.write(data[i++] + "\n");
  }

  if (i < data.length) {
    stream.once("drain", () => write(stream, data, i));
  }
};

const recordReaps = (stream, reaps, latestReap) => {
  // on second thoughts, it's better to run detectMods during data analysis
  // console.log(`reaps: ${reaps}`);
  for (let i = reaps.length - 1; i >= 0; i--) {
    if (!compareReaps(latestReap, reaps[i])) continue;
    latestReap = reaps[i];
    write(stream, [JSON.stringify(reaps[i])]);
  }
  return latestReap;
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
  console.log("connected!");
  retrieveToken().then(value => {
    socket.emit("userConfig", {token: value});
    return value;
  }, reason => {
    console.log(`https request error: ${reason}`);
    if (!socket.disconnected) setTimeout(onConnect, 10000, socket);
  });
};

const connect = (stream, latestReap) => {
  console.log(`attempting connect at ${Date()}`)
  const socket = io.connect("https://reaper.artofproblemsolving.com:443", {reconnect: false, reconnection: false});
  let token, timeout = -1;

  socket.on("connect", () => token = onConnect(socket));
  socket.on("reap", (name, amount, msg) => {
    clearTimeout(timeout);
    socket.emit("recent");
  });
  socket.on("recent", reaps => {
    latestReap = recordReaps(stream, reaps, latestReap);
    clearTimeout(timeout);
    timeout = setTimeout(() => socket.emit("recent"), 5000);
  });
  socket.on("ui-state", state => {
    latestReap = recordReaps(stream, state.recent, latestReap);
    clearTimeout(timeout);
    timeout = setTimeout(() => socket.emit("recent"), 5000);
  });
  socket.on("time", (delta, nextReap, mode) => {
    console.log(`time: ${[delta, nextReap, mode]}`);
  });
  socket.on("connect_error", error => {
    console.log(`socket connection error: ${error.message}`);
    setTimeout(connect, 10000, stream, latestReap);
    socket.disconnect();
  });
  socket.on("disconnect", () => {
    console.log("socket disconnected");
    setTimeout(connect, 10000, stream, latestReap);
    socket.disconnect();
  });
};

console.log("initializing file i/o")
const writeStream = fs.createWriteStream(process.env.LOG_PATH || "./log.txt", {flags: "a"});
let latestReap = [null, -1, null, null, "", null];

fs.stat("./log.txt", (err, stats) => {
  const readStream = fs.createReadStream(process.env.LOG_PATH || "./log.txt", {start: Math.max(0, stats.size - 4096)});
  readStream.setEncoding("utf8");
  readStream.on("data", chunk => {
    const lines = chunk.split("\n");
    if (lines.length < 2) {
      console.log("log empty");
      return;
    }
    latestReap = JSON.parse(lines[lines.length - 2]);
  });
  readStream.on("end", () => {
    connect(writeStream, latestReap);
    readStream.destroy();
  });
});