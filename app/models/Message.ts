export enum ComponentType {
  TEXT,
  MENTION,
  EMOJI,
}

export enum TraitType {
  REPLY,
  ATTACHMENT,
  EMBED,
}

// Component is an abstract message component which can get translated to text content.
// The position of the component is relevant while composing the message.
export abstract class Component {
  private _type: ComponentType;

  constructor(type: ComponentType) {
    this._type = type;
  }

  public get type() {
    return this._type;
  }

  abstract toStoatString(): string;
  abstract toDiscordString(): string;
}

// Trait is an abstract message component which can get translated either into text content, or as an addition to a message (like embed, attachment)
export abstract class Trait {
  private _type: TraitType;

  public get type() {
    return this._type;
  }
}

// UniversalMessage is a message class that can get translated into both Stoat and Discord messages.
// It only supports the features that both platforms support.
export class UniversalMessage {
  private _components: Component[];
  private _traits: Trait[];

  constructor(components: Component[], traits: Trait[]) {
    this._components = components;
    this._traits = traits;
  }

  appendComponent(component: Component) {
    this._components.push(component);
  }

  get components() {
    return this._components;
  }

  get traits() {
    return this._traits;
  }

  renderDiscord(): string {
    const contents = this._components.map((component) =>
      component.toDiscordString(),
    );
    return contents.join("");
  }

  renderStoat(): string {
    const contents = this._components.map((component) =>
      component.toStoatString(),
    );
    return contents.join("");
  }
}
