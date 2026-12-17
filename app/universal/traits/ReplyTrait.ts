import { Trait, TraitType } from "../Message";
import { AttachmentTrait } from "./AttachmentTrait";

export class ReplyTrait extends Trait {
  private _username: string;
  private _avatarURL: string;
  private _content: string;
  private _attachment?: AttachmentTrait;

  constructor() {
    super(TraitType.REPLY);
  }

  setUsername(username: string): this {
    this._username = username;
    return this;
  }

  setAvatarURL(avatarURL: string): this {
    this._avatarURL = avatarURL;
    return this;
  }

  setContent(content: string): this {
    this._content = content;
    return this;
  }

  setAttachment(attachment: AttachmentTrait): this {
    this._attachment = attachment;
    return this;
  }

  toDiscordEntity(): unknown {
    return "a";
  }

  toStoatEntity(): unknown {
    return;
  }
}
