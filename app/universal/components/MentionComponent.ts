import { Component, ComponentType } from "app/universal/Message";

export class MentionComponent extends Component {
  private _username: string;

  constructor(username: string) {
    super(ComponentType.MENTION);
    this._username = username;
  }

  toText(): string {
    return "@" + this._username;
  }

  toStoatString(): string {
    return this.toText();
  }

  toDiscordString(): string {
    return this.toText();
  }
}
