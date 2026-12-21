# How to Run This Bot

1. Install Git, Node.js and npm, latest versions are fine.
2. Navigate to the folder you want the files to be in, and run
`git clone https://github.com/scannose/reaper.git`.
Make sure `socket.io-client` is on version 2.5.0, and not any later version. Blame G.G. Otto for not upgrading socket.io on his server.
3. Set your session ID as follows:
`SET SESSION_ID=session_id` on Windows, and
`export SESSION_ID=session_id` on an Unix environment. You can find your session ID by opening a webpage on AoPS, and then going to devtools -> network -> refresh the page -> select any file -> cookies -> platsessionid. DO NOT SHARE YOUR SESSION ID ANYWHERE, i can and will hack your aops account if you do so.
4. Run `node reaper.js`. You may optionally specify `GAME_ID` and `LOG_PATH`.