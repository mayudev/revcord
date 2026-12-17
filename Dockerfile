FROM node:26-alpine AS build
RUN apk add --no-cache python3 g++ make
WORKDIR /build/
COPY package* ./
RUN npm install
COPY . .
RUN npm run build

FROM node:26-alpine AS prod
WORKDIR /app
COPY --from=build /build .
CMD ["npm", "start"]
