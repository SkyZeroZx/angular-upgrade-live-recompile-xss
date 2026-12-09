import {LitElement, html} from 'lit';

// Design-system owner badge, written with Lit. It is self-contained: it reads nothing from the page
// and takes no attributes. It fetches the record it displays and renders the owner's name.
//
// Two ordinary choices make it a carrier for `UpgradeHelper.compileHtml`:
//   - light DOM, Lit's documented `createRenderRoot` opt-out, so the host page can style it and
//     AngularJS can see its content;
//   - it renders the owner once its own request resolves, like any component that fetches its
//     own data.
export class OwnerBadge extends LitElement {
  static override properties = {owner: {state: true}};
  declare owner: string;

  // Light DOM instead of a shadow root.
  override createRenderRoot() {
    return this;
  }

  override connectedCallback() {
    super.connectedCallback();
    this.owner = '';
    fetch('http://localhost:3003/api/doc.json')
      .then((res) => res.json())
      .then((doc) => (this.owner = doc.name))
      .catch(() => {});
  }

  override render() {
    return html`Owner: ${this.owner}`;
  }
}

customElements.define('owner-badge', OwnerBadge);
