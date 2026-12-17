import { DiscordEventHandler } from "app/discord/handlers/DiscordEventHandler";
import { UniversalMessage } from "app/universal/Message";
import { createMask } from "app/revolt/tools/mask";
import { Client, Message, TextChannel } from "discord.js";
import { ReplyProcessor } from "../processors/ReplyProcessor";
import { ForwardProcessor } from "../processors/ForwardProcessor";

export class OnMessageHandler extends DiscordEventHandler {
  private _replyProcessor: ReplyProcessor;
  private _forwardProcessor: ForwardProcessor;

  constructor(client: Client) {
    super(client);

    this._replyProcessor = new ReplyProcessor(client);
    this._forwardProcessor = new ForwardProcessor(client);
  }

  async handle(message: Message) {
    const mapping = this.findTargetMapping(message.channelId);

    // Message will be ignored
    if (!mapping || !this.shouldBridgeMessage(message, mapping)) {
      return;
    }

    const mask = createMask(
      message.author.username,
      message.author.avatarURL(),
    );

    const universal = new UniversalMessage();

    universal.appendTraits(await this._replyProcessor.handle(message));
    universal.appendTraits(await this._forwardProcessor.handle(message));
  }
}
