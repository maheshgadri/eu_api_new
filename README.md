# EU API

Express + Socket.io + MySQL API. Selfie verification runs a Python script.

## Local setup

    npm install
    python3 -m venv venv && venv/bin/pip install -r requirements.txt
    # put the Firebase key at config/firebaseServiceAccount.json
    npm run dev

## Client requirements

Every request except `POST /auth/firebase-login` and `/uploads/*` needs the header
`Authorization: Bearer <Firebase ID token>`. Call firebase-login first so the user exists.
Tokens expire after an hour: use `getIdToken()` for each request.

Socket.io (Dart):

    IO.io(url, IO.OptionBuilder().setTransports(['websocket'])
        .setAuth({'token': idToken}).build());

Reconnect with a fresh token if the connection is rejected with `Unauthorized`.

## Deploy (Railway)

Railway builds the [Dockerfile](Dockerfile). A push to `main` deploys to production.

1. Add a MySQL database to the project and import your data into it.
2. Attach a volume to the API service, mounted at `/data`, and copy existing photos to `/data/uploads`.
3. Set these service variables (change `MySQL` if the database service has another name):

       DB_HOST=${{MySQL.MYSQLHOST}}
       DB_PORT=${{MySQL.MYSQLPORT}}
       DB_NAME=${{MySQL.MYSQLDATABASE}}
       DB_USER=${{MySQL.MYSQLUSER}}
       DB_PASSWORD=${{MySQL.MYSQLPASSWORD}}
       TRUST_PROXY=1
       FIREBASE_SERVICE_ACCOUNT=<contents of the key file>

4. Set the healthcheck path to `/health` and keep one replica.

## Deploy (Ubuntu server)

1. Install Node 20.19+ or 22, MySQL 8, Nginx, and the build tools:
   `sudo apt install python3-venv python3-dev build-essential cmake`
   (building dlib needs about 4 GB of RAM or swap).
2. Create the database and a limited user:

       CREATE DATABASE eu_dbn CHARACTER SET utf8mb4;
       CREATE USER 'eu_api'@'localhost' IDENTIFIED BY '<strong password>';
       GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
         ON eu_dbn.* TO 'eu_api'@'localhost';

3. Get the code, then `npm ci --omit=dev` and create the venv as above.
4. `cp .env.example .env`, fill it in, and copy the Firebase key over securely. `chmod 600` both.
5. Existing data: import a database dump and copy `uploads/` and `private/`.
6. Run one instance only (online status and chat rooms are held in memory):

       sudo npm install -g pm2
       pm2 start app.js --name eu-api
       pm2 save && pm2 startup

7. Nginx, then HTTPS with `sudo certbot --nginx`:

       server {
         server_name api.example.com;
         client_max_body_size 30m;
         location / {
           proxy_pass http://127.0.0.1:5001;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection "upgrade";
           proxy_set_header Host $host;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
           proxy_read_timeout 90s;
         }
       }

8. Open only ports 22, 80 and 443. Check `https://api.example.com/health`.
9. Back up the database, `uploads/` and `private/` daily.

An existing `likes` or `matches` table needs a unique index on the user pair:

    SHOW INDEX FROM likes;
    SHOW INDEX FROM matches;
