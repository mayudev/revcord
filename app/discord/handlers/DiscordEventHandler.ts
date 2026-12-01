import { Client, Message } from "discord.js";
import { Mapping } from "../../models/interfaces";
import { Main } from "app/Main";

export abstract class DiscordEventHandler {
  protected _client: Client;

  constructor(client: Client) {
    this._client = client;
  }

  private isMessageAuthorBot(message: Message) {
    return (
      message.applicationId === this._client.user!.id || message.author.bot
    );
  }

  protected shouldBridgeMessage(message: Message, target: Mapping) {
    return target.allowBots
      ? message.applicationId === this._client.user!.id
      : this.isMessageAuthorBot(message);
  }

  protected findTargetMapping(channelId: string): Mapping | undefined {
    return Main.mappings.find((mapping) => mapping.discord === channelId);
  }
}
