import { Client } from "discord.js";

export abstract class DiscordEventHandler {
  protected _client: Client;

  constructor(client: Client) {
    this._client = client;
  }

  abstract handle(): void;
}
