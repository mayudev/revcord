import { Platform, Trait, TraitType } from "../Message";

export class LocalReplyTrait extends Trait {
  private _messageId: string;
  private _platform: Platform;

  constructor(platform: Platform) {
    super(TraitType.LOCAL_REPLY);
    this._platform = platform;
  }

  setMessageId(messageId: string): this {
    this._messageId = messageId;
    return this;
  }

  toDiscordEntity(): unknown {
    return "a";
  }

  toStoatEntity(): unknown {
    return;
  }
}
