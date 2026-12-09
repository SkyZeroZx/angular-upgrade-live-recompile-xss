# Angular upgrade XSS PoC: `UpgradeComponent`

Minimal reproduction for `@angular/upgrade/static` 22.3.2 with AngularJS 1.8.3.

An upgraded component writes its AngularJS template into its element and then compiles what is there. The element is
already in the page at that point, so anything that writes into the template while it is inserted is compiled too, and
a value the page only shows as text runs as an expression. It happens in five ways:

- an Angular Element in the legacy template (case 1);
- the same badge one level deeper, inside a legacy component that uses `templateUrl` (case 2);
- a widget that renders after its own request, under an `ng-if` in the legacy template (case 3);
- a light-DOM web component that renders when it connects (case 4);
- `<selectedcontent>` in a customizable `<select>`, where the browser itself writes (case 5).

This is the code, called from the facade's `ngOnInit`:

```ts
// packages/upgrade/src/common/src/upgrade_helper.ts (v22.3.2)
private compileHtml(html: string | TrustedHTML): ILinkFn {
  this.element.innerHTML = html;
  return this.$compile(this.element.childNodes);
}
```

The apps don't use `innerHTML`, `bypassSecurityTrust*`, `$sce.trustAs*` or `ng-bind-html`, and nothing passes data to
`$compile`. Every legacy template is a static string, and the value is a display name that every page shows as text.

Having Angular Elements inside AngularJS templates is something the Elements guide already counts on, in its note about
`disconnect()`:

> Rendering a component in an `ng-if` or `ng-repeat` in `AngularJS`

https://github.com/angular/angular/blob/v22.3.2/adev/src/content/guide/elements.md?plain=1#L167

## Cases

The cases go from the most to the least likely to show up in a real app.

| App                         | Setup                                                                  | Alerts | AngularJS only |
| --------------------------- | ---------------------------------------------------------------------- | ------ | -------------- |
| `case-1-angular-element`    | `@angular/elements` badge in the legacy card                           | 5      | 0              |
| `case-2-nested-templateurl` | case 1, with the badge inside a legacy component with `templateUrl`    | 5      | 0              |
| `case-3-async-widget`       | Lit badge that fetches its own record, under an `ng-if`                | 6      | 0              |
| `case-4-connect-widget`     | vanilla copy button that labels itself with the name in its row        | 5      | 0              |
| `case-5-selectedcontent`    | legacy chip with `<selectedcontent>`, inside a customizable `<select>` | 2      | 0              |

Alerts per page load, three loads each, with `tools/check.mjs` on Chrome 156.0.8078.79. Every case has the same page
written only in AngularJS at `/twin.html`, with the same data and timing and without `@angular/upgrade`, and there the
value stays text. That page has no bundler, so in cases 1, 2 and 3 it uses a plain custom element that renders at the
same moment instead of the Angular Element or Lit. With a normal name (`BENIGN=1`) every page just shows it.

## Run

Requires Node `^22.22.3 || ^24.15.0 || >=26.0.0` and Chrome.

```bash
node backend.mjs
```

The backend returns the data for cases 1, 2, 4 and 5 on port 3000, with the payload already saved as a display name.
Case 3 has its own API, `node api.mjs` inside its folder, on port 3003. In another terminal:

```bash
cd case-1-angular-element    # or case-2-nested-templateurl, case-3-async-widget, case-4-connect-widget, case-5-selectedcontent
npm install
npm start
```

```text
http://localhost:4301/
http://localhost:4302/
http://localhost:4303/
http://localhost:4304/
http://localhost:4305/
```

Expected alert: `localhost`. It runs once per digest, so the pages alert more than once. The AngularJS only version of
each page is at `/twin.html`.

To count the alerts instead of closing them:

```bash
node tools/check.mjs --url http://localhost:4301 --text .card --reps 3
```

It drives the installed Chrome over the DevTools protocol, without dependencies, and prints one JSON line per load with
the alerts, the text of the selectors you pass and the console errors, so a broken page is not counted as a 0. Each
case README has its commands.

## Why

When `ngOnInit` runs, the facade's element is already in the page. The `innerHTML` assignment connects every custom
element in the template before it returns, so whatever they render, or what the browser copies into
`<selectedcontent>`, is already there when the next line compiles. When AngularJS creates the same component under
`ng-if` or `ng-repeat`, it writes the template into a detached node and compiles it there, before anything in it is
connected. That is why the AngularJS only pages stay at 0.

Cases 2 and 3 get there later.

In case 2 the facade links its template in place, without a clone. So when the `templateUrl` of a component inside it
arrives, AngularJS writes the file into a node that is already in the page and compiles it there. On its own, AngularJS
compiles it on the template node and then clones it into the page. A fix that only moves `compileHtml` out of the page
closes case 1 but not case 2, the case README has the snippet to try it.

In case 3, `ngIf` keeps its element as a template and only compiles it on the first transclusion. The span was parsed
in the page, so the badge was already connected, and its request comes back before the condition is true. Without the
`ng-if`, or with `ng-if="true"`, the same badge is 0.

It needs:

- An `UpgradeComponent` facade, as in the upgrade guide.
- A writer in the legacy template: an Angular Element, a light-DOM web component or `<selectedcontent>`. AngularJS
  doesn't compile shadow roots, so a component with shadow DOM is not a writer.
- The data arriving after AngularJS bootstrapped, which is the normal case for data from a server. Text that is already
  in the page at bootstrap is compiled by AngularJS itself.
- Case 5: a browser with customizable `<select>`.
- No CSP blocking `'unsafe-eval'`, since the payload uses the Function constructor.

`ng-include` and `ng-view` compile live nodes in AngularJS too, and an `ng-include` version of case 1 alerts without the
bridge. These apps don't use them, the legacy markup is component templates.

GHSA-ffj9-42qx-f38h and GHSA-xv7p-c2jx-4fj7 are the same kind of bug in `downgradeComponent()`. Their fix, #72235, only
changed `downgrade_component.ts`, and `upgrade_helper.ts` and `upgrade_component.ts` are the same in 22.3.0, 22.3.2,
21.2.27 and `main`. Only 22.3.2 was tested, and only in Chrome.

## Other writers

`tools/fuzz-writers.mjs` looks for writers that come with the browser. It runs the two lines of `compileHtml` with every
combination of 183 HTML, SVG and MathML elements, 6 attribute sets, 13 containers and 2 nestings, and checks if a
marker from outside the template shows up in its text or attributes:

```bash
node tools/fuzz-writers.mjs --mode both --out evidence/fuzz-writers.jsonl
```

| Mode                                        | Windows | Hits  | Writers found                       |
| ------------------------------------------- | ------- | ----- | ----------------------------------- |
| `native`: nothing defined                   | 28,548  | 24    | `<selectedcontent>` only            |
| `control`: a widget that renders on connect | 28,548  | 8,808 | the widget, from 4 source positions |

Chrome 158.0.8127.89, and the same rows on Chrome 156.0.8078.79. All 24 native hits are `<selectedcontent>` in the two
`<select>` containers. The control mode only shows that the check can see a writer. The sweep only covers the moment of
the `innerHTML` assignment, cases 2 and 3 use a later one.

## A second path: `prepareTransclusion()`

`prepareTransclusion()` hands the nodes Angular rendered inside the facade to the transclude function as they are, while
AngularJS on its own transcludes a fresh copy of the template. `ngOptions` compiles the placeholder option it finds in
its select ("compile the element since there might be bindings in it"), so through the bridge it compiles what Angular
rendered:

```ts
// legacy select wrapper, the placeholder comes from the caller
angular.module('legacy', []).component('ownerSelect', {
  bindings: {opts: '<'},
  transclude: true,
  template: `<select ng-if="$ctrl.opts.length" ng-model="$ctrl.sel"
                     ng-options="o for o in $ctrl.opts" ng-transclude></select>`,
});

// its facade
@Directive({selector: 'owner-select'})
class OwnerSelect extends UpgradeComponent {
  @Input() opts: string[] = [];
  constructor() { super('ownerSelect', inject(ElementRef), inject(Injector)); }
}

// the Angular form, the owner is a plain interpolation
@Component({
  selector: 'task-form',
  imports: [OwnerSelect],
  template: `<owner-select [opts]="opts()">
               <option value="">Current owner: {{ owner() }}</option>
             </owner-select>`,
})
class TaskForm { owner = input(''); opts = input<string[]>([]); }
```

In a hybrid page it alerts 4 times per load on 22.3.2 and 21.2.27, and the same page in AngularJS only shows the value
as text. It's not a case because it needs `ng-transclude` on the `<select>` itself (`ngOptions` is terminal and only
looks at the select's direct children), which is rare. AngularJS alone also runs it if app code writes the data into
that option while linking.

## References

Quotes are copied from the docs. The upgrade guide is no longer on angular.dev, so its link points to the archived copy
(16.2.12).

- Code:
  [`compileHtml()`](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/src/common/src/upgrade_helper.ts#L253-L256),
  [the element is the live host](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/src/common/src/upgrade_helper.ts#L68),
  [`ngOnInit`](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/static/src/upgrade_component.ts#L127-L130),
  [`prepareTransclusion()`](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/src/common/src/upgrade_helper.ts#L154-L165),
  [the template is linked in place](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/static/src/upgrade_component.ts#L187),
  Angular Elements [renders when it connects](https://github.com/angular/angular/blob/v22.3.2/packages/elements/src/component-factory-strategy.ts#L200-L217)
- AngularJS writes a component template into its node
  [compile.js#L3173](https://github.com/angular/angular.js/blob/v1.8.3/src/ng/compile.js#L3173), element transclusion
  keeps the node as the template [#L3034-L3041](https://github.com/angular/angular.js/blob/v1.8.3/src/ng/compile.js#L3034-L3041)
  and compiles it on the first transclusion
  [#L2891-L2900](https://github.com/angular/angular.js/blob/v1.8.3/src/ng/compile.js#L2891-L2900), `publicLinkFn`
  clones the compiled template [#L2471](https://github.com/angular/angular.js/blob/v1.8.3/src/ng/compile.js#L2471), a
  late `templateUrl` is written into its node [#L3677](https://github.com/angular/angular.js/blob/v1.8.3/src/ng/compile.js#L3677)
  and compiled there [#L3690](https://github.com/angular/angular.js/blob/v1.8.3/src/ng/compile.js#L3690), and only a
  linked copy is cloned [#L3701-L3709](https://github.com/angular/angular.js/blob/v1.8.3/src/ng/compile.js#L3701-L3709),
  and `ngOptions` compiles the placeholder
  [ngOptions.js#L556-L557](https://github.com/angular/angular.js/blob/v1.8.3/src/ng/directive/ngOptions.js#L556-L557)
- Upgraded components: "You can _upgrade_ AngularJS component directives and then use them from Angular."
  [upgrade.md#L442-L467](https://github.com/angular/angular/blob/16.2.12/aio/content/guide/upgrade.md?plain=1#L442-L467)
- `@angular/upgrade` is in maintenance mode: "We will not be accepting any new features or bug fixes other than security
  fixes." [README.md#L3](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/README.md?plain=1#L3)
- "If an attacker has access to control AngularJS templates or expressions, they can exploit an AngularJS application
  via an XSS attack, regardless of the version."
  [security.ngdoc#L35-L36](https://github.com/angular/angular.js/blob/v1.8.3/docs/content/guide/security.ngdoc#L35-L36)
- "When a value is inserted into the DOM from a template binding, or interpolation, Angular sanitizes and escapes
  untrusted values."
  [security.md#L40](https://github.com/angular/angular/blob/v22.3.2/adev/src/content/guide/security.md?plain=1#L40)
- GHSA-xv7p-c2jx-4fj7 counts writes made "even via safe DOM text APIs such as `$element.text()` or `textContent`", and
  its fix is [#72235](https://github.com/angular/angular/pull/72235).
