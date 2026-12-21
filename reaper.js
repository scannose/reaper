import fs from 'fs';
import https from 'https';
import io from "socket.io-client";

const detectMods = (msg, special) => {
  const mods = [];
  if (msg.includes("data-alarm-clock")) mods.push("alarmClockUse");
  if (msg.includes("data-credit-card")) mods.push("creditCardUse");

  const msglc = msg.toLowerCase().replaceAll(/<[^<>]*>/g, "");

  if (msglc.includes("double reap")) mods.push("doubleReap");
  if (msglc.includes("triple reap")) mods.push("tripleReap");
  if (msglc.includes("quadruple reap")) mods.push("quadrupleReap");
  if (msglc.includes("quintuple reap")) mods.push("quintupleReap");
  if (msglc.includes("octuple reap")) mods.push("octupleReap");
  if (msglc.includes("hex reap")) mods.push("hexReap");
  if (msglc.includes("deluxe reap")) mods.push("deluxeReap");
  if (msglc.includes("half reap")) mods.push("halfReap");
  if (msglc.match(/\+[0-9]+/g)) mods.push("bonusReap");
  if (msglc.match(/\-[0-9]+/g)) mods.push("penaltyReap");
  if (msglc.includes("snipe bounty")) mods.push("snipeBounty");

  if (msglc.includes("ghost reap")) mods.push("ghostReap");
  if (msglc.includes("wisp reap")) mods.push("wispReap");
  if (msglc.includes("poltergeist reap")) mods.push("poltergeistReap");
  if (msglc.includes("phantom reap")) mods.push("phantomReap");

  if (msglc.match(/(and( acquired)?|,) a coupon/g)) mods.push("coupon");
  if (msglc.match(/(and( acquired)?|,) a free reap/g)) mods.push("freeReap");
  if (msglc.match(/(and( acquired)?|,) a credit card/g)) mods.push("creditCard");
  if (msglc.match(/(and( acquired)?|,) an? alarm clock/g)) mods.push("alarmClock");
  if (msglc.match(/(and( acquired)?|,) a pocket watch/g)) mods.push("pocketWatch");
  if (msglc.match(/(and( acquired)?|,) a sturdy pocket watch/g)) mods.push("sturdyPocketWatch");
  if (msglc.match(/(and( acquired)?|,) a broken pocket watch/g)) mods.push("brokenPocketWatch");
  if (msglc.match(/(and( acquired)?|,) a broken pocket watch/g)) mods.push("receipt");
  if (msglc.match(/(and( acquired)?|,) a weak lucky charm/g)) mods.push("weakLuckyCharm");
  if (msglc.match(/(and( acquired)?|,) a lucky charm/g)) mods.push("luckyCharm");
  if (msglc.match(/(and( acquired)?|,) a strong lucky charm/g)) mods.push("strongLuckyCharm");
  if (msglc.match(/(and( acquired)?|,) a wire ?cutter/g)) mods.push("wirecutter");
  if (msglc.match(/(and( acquired)?|,) a paperclip/g)) mods.push("paperclip");
  if (msglc.match(/(and( acquired)?|,) a raffle ticket/g)) mods.push("raffleTicket");
  if (msglc.match(/(and( acquired)?|,) a golden raffle ticket/g)) mods.push("goldenRaffleTicket");
  if (msglc.match(/(and( acquired)?|,) a passport/g)) mods.push("passport");
  if (msglc.match(/(and( acquired)?|,) a blank invitation/g)) mods.push("blankInvitation");
  if (msglc.match(/(and( acquired)?|,) a tripwire/g)) mods.push("tripwire");

  if (msglc.includes("also added to the")) mods.push("jackpotAdded");
  if (msglc.includes("won the pot")) mods.push("jackpotWon");

  if (msglc.includes("you got sniped")) mods.push("sniped");
  if (msglc.includes("refunded")) mods.push("receiptUse");
  if (msglc.includes("set aside")) mods.push("paperclipUse");

  if (msglc.includes("includes streak bonus")) mods.push("streak");
  if (msglc.includes("power streak bonus")) mods.push("powerStreak");
  if (msglc.includes("super streak bonus")) mods.push("superStreak");
  if (msglc.includes("mega streak bonus")) mods.push("megaStreak");

  if (special && special.type == "raffleTicketUse") mods.push("raffleTicketUse");
  if (special && special.type == "passportDefect") mods.push("passportDefect");
  if (special && special.type == "luckyCharmUse") mods.push("luckyCharmUse");

  return mods;
};

const compareReaps = (reap1, reap2) => {
  if (reap1[1] == reap2[1]) return reap1[3].length < reap2[3].length;
  return reap1[1] < reap2[1];
};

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
  console.log("connected!");
  retrieveToken().then(value => {
    socket.emit("userConfig", {token: value});
  }, reason => {
    console.log(`https request error: ${reason}`);
    if (!socket.disconnected) setTimeout(onConnect, 10000, socket);
  });
};

const connect = (stream, latestReap) => {
  console.log(`attempting connect at ${Date()}`)
  const socket = io.connect("https://reaper.artofproblemsolving.com:443", {reconnect: false, reconnection: false});

  socket.on("connect", () => onConnect(socket));
  socket.on("recent", reaps => {
    console.log(`reaps: ${reaps}`);
    for (let i = reaps.length - 1; i >= 0; i--) {
      if (!compareReaps(latestReap, reaps[i])) continue;
      latestReap = reaps[i];
      write(stream, [[reaps[i][0], reaps[i][1], reaps[i][2], detectMods(reaps[i][4], reaps[i][5])]]);
    }
  });
  socket.on("ui-state", state => {
    const reaps = state.recent;
    console.log(`reaps: ${reaps}`);
    for (let i = reaps.length - 1; i >= 0; i--) {
      if (!compareReaps(latestReap, reaps[i])) continue;
      latestReap = reaps[i];
      write(stream, [[reaps[i][0], reaps[i][1], reaps[i][2], detectMods(reaps[i][4], reaps[i][5])]]);
    }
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
let latestReap = [null, -1, null, []];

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