import { Trait, TraitType } from "../Message";

export class AttachmentTrait extends Trait {
  private _url: string;

  constructor() {
    super(TraitType.ATTACHMENT);
  }

  setUrl(url: string): this {
    this._url = url;
    return this;
  }

  toDiscordEntity(): unknown {
    return "a";
  }

  toStoatEntity(): unknown {
    return;
  }
}
