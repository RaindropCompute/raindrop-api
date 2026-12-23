FROM node:22.23.4-bookworm
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y

RUN apt install -y ffmpeg

WORKDIR /opt/api

COPY .yarn .yarn
COPY .yarnrc.yml .
COPY package.json .
COPY yarn.lock .

RUN yarn --immutable

COPY . .

RUN yarn prisma generate
RUN yarn build

ENTRYPOINT ["yarn", "start"]
