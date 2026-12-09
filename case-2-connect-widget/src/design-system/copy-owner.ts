// Design-system copy button. It labels itself with the text it copies ("Copy Ada Lovelace"), read
// from the row it sits in. Vanilla, light DOM. Importing this module registers it.
customElements.define(
  'copy-owner',
  class extends HTMLElement {
    connectedCallback() {
      const name = this.closest('.row')?.querySelector('.owner')?.textContent ?? '';
      this.textContent = `Copy ${name}`;
      this.onclick = () => navigator.clipboard?.writeText(name);
    }
  },
);
