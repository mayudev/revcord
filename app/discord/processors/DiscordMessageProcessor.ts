import { Trait } from "app/universal/Message";
import { Client, Message } from "discord.js";

export abstract class DiscordMessageProcessor {
  protected _client: Client;

  constructor(client: Client) {
    this._client = client;
  }

  abstract handle(message: Message): Trait[] | Promise<Trait[]>;
}
