# Case 2: case 1 one level deeper, in a `templateUrl` component

Same app as case 1, but the badge is not in the legacy card's own template. The card uses another legacy component,
written the usual AngularJS way with its markup in its own file:

```ts
export const legacyCard = {
  template: '<span class="card">Owner: <owner-line></owner-line></span>',
};

export const ownerLine = {
  templateUrl: 'owner-line.html',
};
```

```html
<!-- public/owner-line.html -->
<owner-badge></owner-badge>
```

`<owner-badge>` is the Angular Element from case 1. When the facade compiles the card, `owner-line.html` hasn't arrived
yet, so at that moment the badge doesn't exist. AngularJS asks for the file and compiles it when it comes back. The
facade links the card in place, without a clone, so AngularJS writes the file into a node that is already in the page,
the badge connects and renders the owner, and then AngularJS compiles it. When AngularJS links a copy, like it does on
its own, it writes the file into the template node, compiles it there and only then clones it into the page.

This is the case that a fix which only moves `compileHtml` out of the page doesn't cover. To try it, replace
`compileHtml` in `node_modules/@angular/upgrade/fesm2022/static.mjs` (line 761 in 22.3.2) with this, delete `.angular/`
and run `npm start` again:

```js
compileHtml(html) {
  const holder = document.implementation.createHTMLDocument('').createElement('div');
  holder.innerHTML = html;
  const nodes = Array.from(holder.childNodes);
  const linkFn = this.$compile(nodes);
  this.element.replaceChildren(...nodes);
  return linkFn;
}
```

With that change case 1 is 0, and this case still alerts 5 times.

## Steps

Start the backend from the repo root (`node backend.mjs`), then:

```
npm install
npm start
```

Open http://localhost:4302/. The alert shows up 5 times on load and the card reads `Owner:`.

The AngularJS only version at http://localhost:4302/twin.html has the same card, the same `owner-line` with
`templateUrl` and the plain badge from case 1. It shows `Owner: {{constructor.constructor('…')()}}` and nothing runs.
With `BENIGN=1 node backend.mjs` the hybrid shows `Owner: Mallory`.

```bash
node tools/check.mjs --url http://localhost:4302           --text .card --reps 3
node tools/check.mjs --url http://localhost:4302/twin.html --text .card --reps 3
```

## Files

- `src/legacy/legacy-card.component.ts`: the legacy card, it uses `<owner-line>`
- `src/legacy/owner-line.component.ts`: the legacy component with `templateUrl`
- `public/owner-line.html`: its template, with the badge
- `src/main.ts`: registers both legacy components
- `public/twin.html`: the AngularJS only version
- the rest is the same as case 1
