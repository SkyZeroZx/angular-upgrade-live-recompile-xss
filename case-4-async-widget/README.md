# Case 4: a widget that renders after its own request

Cases 1 to 3 all need a writer that lands its text inside the `innerHTML` assignment itself, in the
same task as the `$compile` call on the next line. This one does not. Its writer is a Lit element
that renders the owner when its own `fetch` resolves, a task or more after it was connected, and it
still ends up compiled, because the legacy template does not hand all of itself to `$compile` at
once.

The badge is the textbook self-contained web component. It reads nothing from the page: no sibling
text, no ancestor attribute, no shared state, and no attribute of its own. It fetches the record it
displays and renders it.

```ts
export class OwnerBadge extends LitElement {
  static override properties = {owner: {state: true}};
  declare owner: string;

  override createRenderRoot() {
    return this; // light DOM instead of a shadow root
  }

  override connectedCallback() {
    super.connectedCallback();
    this.owner = '';
    fetch('http://localhost:3004/api/doc.json')
      .then((res) => res.json())
      .then((doc) => (this.owner = doc.name))
      .catch(() => {});
  }

  override render() {
    return html`Owner: ${this.owner}`;
  }
}
```

The legacy chip that uses it is a static template, and it reveals the badge once it has loaded the
task it is for:

```ts
export const ownerChip = {
  template: '<span class="chip" ng-if="$ctrl.task"><owner-badge></owner-badge></span>',
  controller: [
    '$http',
    function (this: any, $http: any) {
      this.$onInit = () => {
        $http.get('http://localhost:3004/api/task.json').then((res: any) => (this.task = res.data));
      };
    },
  ],
};
```

The migrated panel renders the document's title and the chip. Nothing in the application renders
the owner's name: the legacy page passes the document to the panel, which shows only its title, and
the badge fetches the name for itself.

```ts
@Component({
  selector: 'doc-panel',
  standalone: false,
  template: `
    @if (doc(); as d) {
      <div class="card">
        <span class="title">{{ d.title }}</span>
        <owner-chip></owner-chip>
      </div>
    }
  `,
})
export class DocPanelComponent {
  doc = input<{id: string; title: string} | undefined>(undefined);
}
```

## Run

This case has its own API, on port 3004.

```bash
node api.mjs
npm install
npm start
```

http://localhost:4304/ alerts `localhost` six times on load. The card reads `Q4 plan` and the badge
shows the stored text. The control is at http://localhost:4304/twin.html.

## Measured

`@angular/upgrade` 22.3.2, AngularJS 1.8.3, `lit` 3.3.3, Chrome 156.0.8078.79 headless, three loads
per row, same count on every load:

| Page                                                | Alerts | Badge shows                      |
| --------------------------------------------------- | ------ | -------------------------------- |
| hybrid, stored value                                | 6      | `Owner: Owner: {{constructor…}}` |
| control, stored value                               | 0      | `Owner: {{constructor…}}`        |
| hybrid, `BENIGN=1 node api.mjs`                     | 0      | `Owner: Mallory Owner: Mallory`  |
| hybrid, chip without the `ng-if`                    | 0      | `Owner: {{constructor…}}`        |
| hybrid, chip with `ng-if="true"`                    | 0      | `Owner: {{constructor…}}`        |
| hybrid, the control's plain element in place of Lit | 6      | `Owner: {{constructor…}}`        |

```bash
node tools/check.mjs --url http://localhost:4304           --text .card --reps 3 --settle 3000
node tools/check.mjs --url http://localhost:4304/twin.html --text .card --reps 3 --settle 3000
```

The last three rows each change one file. For the two `ng-if` rows, change the template in
`src/legacy/owner-chip.component.ts` to `<span class="chip"><owner-badge></owner-badge></span>` or
to `<span class="chip" ng-if="true">...`. For the last row, replace
`src/design-system/owner-badge.ts` with the element defined in `public/twin.html`.

Both pages show the stored value as text. The control shows it once and nothing runs; the hybrid
alerts six times. With Lit the hybrid shows `Owner:` twice, with an ordinary name too: AngularJS's
linked copy keeps the text Lit had already rendered, and the badge in that copy renders again next
to it, since Lit does not reuse nodes it didn't create. The first `Owner:` is the compiled copy,
whose expression ran and printed nothing. With the control's plain element, which replaces its
content, the hybrid shows exactly the control's text and still alerts six times. Same value, same
writer, same text on both pages: what differs is who compiles it.

The two `ng-if` rows are the discriminator. Remove the `ng-if` and the same badge, in the same
template, measures 0. That is the shape cases 1 to 3 use, and an asynchronous writer is harmless in
it. Make the condition already true when the bridge compiles and it is 0 again. What matters is not
that the template has an `ng-if`, but that the `ng-if` is still false at that moment.

## Why

`UpgradeHelper.compileHtml`
([`upgrade_helper.ts#L253-L256`](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/src/common/src/upgrade_helper.ts#L253-L256))
assigns the legacy template to the live host and compiles the result:

1. the `innerHTML` assignment parses the template into the host, which is in the document, so
   `owner-badge` connects and issues its request;
2. `$compile(this.element.childNodes)` reaches the `ng-if`. `ngIf` is `transclude: 'element'`, so
   AngularJS does not compile that span: it takes the node out and keeps it as the directive's
   template, with a comment in its place (`applyDirectivesToNode`, `angular.js` 1.8.3 lines
   10356-10363), to be compiled at the first transclusion (`compilationGenerator`, line 10207);
3. the chip's request resolves, `$ctrl.task` becomes truthy, `ngIf` transcludes for the first time,
   and AngularJS compiles that stored span, including whatever is in it by then.

Between 2 and 3 the badge's request comes back and Lit renders `Owner: <the stored value>` into the
span. Step 3 compiles that text as template source. AngularJS has had no expression sandbox since
1.6, so the `{{ }}` in it is arbitrary JavaScript.

In the three earlier cases the window is the gap between two adjacent statements, which only a writer
that renders on connect can use. Here the window is the gap between the parse and the first
transclusion, which is as long as whatever the `ng-if` is waiting for.

The pure AngularJS control runs the same chip with the same `ng-if` and a badge that behaves the
same way (a plain element, since the page has no bundler). AngularJS compiles a component's template
on detached nodes, so the badge is never connected while the template
is being compiled: it connects when the linked clone is inserted, writes afterwards, and nothing
compiles its text. That is why the control is 0 while the page still displays the same string.

## Files

- `api.mjs`: the API for this case, on port 3004
- `src/design-system/owner-badge.ts`: the badge, Lit, light DOM, fetches its own record
- `src/legacy/owner-chip.component.ts`: the legacy chip, a static template with an `ng-if`
- `src/legacy/doc-page.component.ts`: the legacy page, loads the document
- `src/angular/doc-panel.component.ts`: the migrated panel
- `src/angular/owner-chip.facade.ts`: the facade from the upgrade guide
- `src/angular/app.module.ts`: the hybrid setup from the upgrade guide
- `public/twin.html`: the pure AngularJS control
