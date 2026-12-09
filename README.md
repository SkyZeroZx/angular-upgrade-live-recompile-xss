# XSS via AngularJS double compilation in `@angular/upgrade`'s `UpgradeComponent`

Reproductions for `@angular/upgrade/static` 22.3.2 (the latest release, which includes the PR #72235
fix) with AngularJS 1.8.3.

An `UpgradeComponent` facade writes the legacy template into its host element, which is already in
the document, and then compiles whatever ended up in that subtree:

```ts
// packages/upgrade/src/common/src/upgrade_helper.ts (v22.3.2) #L253-L256
private compileHtml(html: string | TrustedHTML): ILinkFn {
  this.element.innerHTML = html;                  // this.element is the live host (#L68)
  return this.$compile(this.element.childNodes);  // compiles the DOM as the browser left it
}
```

The facade runs from `ngOnInit`, so the host is attached, and the `innerHTML` assignment upgrades and
connects every custom element in the template before it returns. Whatever those elements, or the
browser, write into the subtree at that moment is compiled by the next line as template source.
AngularJS has had no expression sandbox since 1.6, so a `{{ }}` in that text is arbitrary
JavaScript.

This is the class of GHSA-ffj9-42qx-f38h and GHSA-xv7p-c2jx-4fj7, AngularJS double compilation of
content that was rendered from data, in the other direction. Both advisories and the PR #72235 fix
are about `downgradeComponent()`. This sink is reached from `UpgradeComponent`, and that fix did not
touch it.

The apps here don't do anything unsafe: no `innerHTML`, `bypassSecurityTrust*`, `$sce.trustAs*` or
`ng-bind-html`, and no `$compile`/`$parse`/`$interpolate` on data. Every legacy template is a static
string. The stored value is a display name that every page renders as text, through an Angular
`{{ }}` in cases 1 to 3 and through Lit's text binding in case 4. That text is what gets compiled.

## Impact

Anyone who can save a value that a page renders as text, such as their own display name, runs
JavaScript in the application's origin for every user who opens that page. There is no interaction:
every case fires on load.

Pure Angular applications are not affected, and neither are hybrid applications that don't use
`UpgradeComponent`. Because the evaluation is AngularJS's `$compile()`, not Angular's compiler, the
production AOT build is affected (`npm start` here serves the production build).

Measured on `@angular/upgrade` 22.3.2. `upgrade_helper.ts` and `upgrade_component.ts` are
byte-identical in 22.3.0, 22.3.2, 21.2.27 and `main` (2026-12-08), so 21.2.x runs the same code; it
was not measured with these cases.

## Preconditions

- **Hybrid application with an `UpgradeComponent` facade**, as in the upgrade guide.
- **A writer in the upgraded legacy template:** an Angular Element (case 1), a light-DOM web
  component (cases 2 and 4) or `<selectedcontent>` (case 3). Shadow-DOM components are not writers
  here, because AngularJS doesn't compile shadow roots.
- **Data that arrives after AngularJS bootstrapped**, with the facade created after it, here under
  `@if`/`@for` over loaded data. Text that is already in the page when AngularJS bootstraps is
  compiled by AngularJS itself, the classic AngularJS template injection, so it is not claimed. Case
  4 also needs an `ng-if` in the legacy template that is still false when the facade compiles.
- **User-controlled data** in what the writer renders.

No other bug is needed, in the application or anywhere else.

## Cases

Each case is a small hybrid app plus a pure AngularJS 1.8.3 control at `/twin.html`: same page, same
stored value, same data timing, `ng-if`/`ng-repeat` instead of `@if`/`@for`, and no
`@angular/upgrade`. Cases 2 and 3 use the same writer in both pages. The control pages have no
bundler, so cases 1 and 4 use a plain custom element there that renders at the same moment as the
hybrid's writer: on connect in case 1, after its own request in case 4. If a control fired, the
problem would be AngularJS's. None of them do.

| Case                                                | Writer                                | Hybrid | Control |
| --------------------------------------------------- | ------------------------------------- | ------ | ------- |
| [`case-1-angular-element`](case-1-angular-element/) | an `@angular/elements` custom element | 5      | 0       |
| [`case-2-connect-widget`](case-2-connect-widget/)   | a vanilla light-DOM widget            | 5      | 0       |
| [`case-3-selectedcontent`](case-3-selectedcontent/) | the browser, via `<selectedcontent>`  | 2      | 0       |
| [`case-4-async-widget`](case-4-async-widget/)       | a Lit widget, after its own request   | 6      | 0       |

Alerts per page load; each one is an execution of the stored value. `@angular/upgrade` 22.3.2,
AngularJS 1.8.3, Chrome 156.0.8078.79 headless, `tools/check.mjs`, three loads per row, same count
every time and no console errors. Cases 1 to 3 give the same counts on Chrome 158.0.8127.89.
With an ordinary name (`BENIGN=1 node backend.mjs`, or `BENIGN=1 node api.mjs` for case 4) every
row is 0 and the pages show the name.

In case 1 both halves are Angular code: `@angular/elements` writes the value and `@angular/upgrade`
compiles it. Case 3 has no writer code at all: the browser makes the copy. Case 2's control shows
the order of events: pure AngularJS renders `Copy {{u.name}}`, the literal, because it compiled
detached nodes before interpolating. The hybrid renders `Copy Ada Lovelace`, so it read text Angular
had already rendered, and then compiled it. Case 4 isolates the timing: the same badge in the same
template measures 0 without the `ng-if`, and 0 again when the `ng-if` is already true.

## Run

Node `^22.22.3 || ^24.15.0 || >=26.0.0` and Chrome.

```bash
node backend.mjs            # API on :3000 for cases 1 to 3, the stored value is already in the data
cd case-1-angular-element   # or case-2-connect-widget, case-3-selectedcontent
npm install
npm start                   # http://localhost:4301 (4302, 4303); the control is at /twin.html
```

Case 4 has its own API instead: `node api.mjs` in `case-4-async-widget`, then the same two npm
commands; it serves http://localhost:4304.

The stored value is `{{constructor.constructor('alert(document.domain)')()}}`, so an execution is an
alert that says `localhost`. It runs once per digest that evaluates it, which is why a hybrid page
alerts more than once per load.

To count instead of watching:

```bash
node tools/check.mjs --url http://localhost:4301 --text .card --reps 3
```

`tools/check.mjs` drives the installed Chrome over the DevTools protocol (no dependencies) and prints
one JSON row per load: how many alerts, what they said, the text of the selectors you pass, and
console errors, so a broken page isn't mistaken for a 0. It injects nothing; the dialogs are counted
and dismissed over CDP. Each case's README has its exact commands.

## Other carriers

A carrier is anything that puts page data into the template's subtree during that `innerHTML`
assignment. `tools/fuzz-writers.mjs` runs the bridge's two statements with nothing else around them:

```js
host.innerHTML = template; // host is attached to the document
read(host);                // same task, nothing can run in between
```

It tries every combination of 183 HTML, SVG and MathML element names, 6 attribute sets, 13
containers and 2 nestings. Each container holds a marker somewhere outside the template: sibling
text, an ancestor attribute, parent text, a `<label for>`, form values, a `<datalist>`, a
`<select><button>`, `<details>`, a table header, an SVG `<symbol>`, slotted shadow content,
`document.title` and `localStorage`. A hit means the marker shows up in the subtree's text or in any
attribute value, since AngularJS interpolates both. Windows that stay clean are read again two
frames later, to see whether the marker arrives at all. Note what that second read does and does
not tell you: in this window a late arrival is harmless, because the `$compile` call has already
run. The sweep models the immediate window only; it does not model a subtree that `$compile` stored
for later, which is the window case 4 uses.

```bash
node tools/fuzz-writers.mjs --mode both --out evidence/fuzz-writers.jsonl
```

| Mode                               | Windows | Hits  | Carriers found                      |
| ---------------------------------- | ------- | ----- | ----------------------------------- |
| `native`: nothing defined          | 28,548  | 24    | `<selectedcontent>` only            |
| `control`: one connect-time widget | 28,548  | 8,808 | the widget, from 4 source positions |

Chrome 158.0.8127.89; a re-run on Chrome 156.0.8078.79 gives the same rows. All 24 native hits are
`<selectedcontent>` in the two `<select>` containers, with all six attribute sets, so the element
itself is the carrier. Nothing arrived late in this window either (0 of 4,000 re-read windows),
which says something about this window and nothing about the stored-template one. The `control`
mode shows that the oracle does see a known carrier; without it, a zero from the native sweep
wouldn't mean much. Its 4 source positions are what that probe reads, not everything a real widget
could read (`document.title`, storage, its own cache).

So in this window, on this browser, the carriers are widget code that renders on connect plus
`<selectedcontent>`, and a fix aimed at only one of the two leaves the other. In the stored-template
window the set is wider: any writer that lands its text before the first transclusion, whenever that
is, including the libraries whose first render is a microtask or a request later
([`case-4-async-widget`](case-4-async-widget/)). `evidence/fuzz-writers.jsonl` has one row per
distinct hit family plus the totals for each mode.

## A second path, with no writer: `prepareTransclusion()`

No custom element, no browser feature and no widget here, just two interpolations. It goes through
another method of the same helper, called from the same `ngOnInit`
([`upgrade_component.ts#L129`](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/static/src/upgrade_component.ts#L129)),
so a fix limited to `compileHtml` leaves it. It needs a template shape that is rare (see below), so
it's a snippet and not a case.

`UpgradeHelper.prepareTransclusion()`
([`upgrade_helper.ts#L154-L165`](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/src/common/src/upgrade_helper.ts#L154-L165))
takes the host's child nodes, which Angular has already rendered, and passes those same nodes to the
transclude function without cloning them:

```ts
let $template = this.extractChildNodes(); // the nodes Angular rendered, taken out of the host
const attachChildrenFn = (scope, cloneAttachFn) => cloneAttachFn($template, scope);
```

AngularJS's own `publicLinkFn` clones the compiled template before handing it over
(`JQLitePrototype.clone.call($compileNodes)`, `angular.js` 1.8.3 line 9793, in
[`compile.js`](https://github.com/angular/angular.js/blob/v1.8.3/src/ng/compile.js)), so a
transclude function normally gets nodes whose `{{ }}` is still literal, and the values are filled in
later by watchers. `ngOptions` relies on that when it recompiles the placeholder option it finds in
the select (`angular.js` 1.8.3 line 32749, "compile the element since there might be bindings in
it"): recompiling text that still says `{{ }}` just registers the developer's own expression again.
Through the bridge, that text is what Angular rendered, which is the stored value.

```ts
const STORED_OWNER = `{{constructor.constructor('alert(document.domain)')()}}`;

// legacy: a select wrapper whose placeholder option comes from the caller
angular.module('legacy', []).component('ownerSelect', {
  bindings: {opts: '<'},
  transclude: true,
  template: `<select ng-if="$ctrl.opts.length" ng-model="$ctrl.sel"
                     ng-options="o for o in $ctrl.opts" ng-transclude></select>`,
});

// its facade, from the upgrade guide
@Directive({selector: 'owner-select'})
class OwnerSelect extends UpgradeComponent {
  @Input() opts: string[] = [];
  constructor() { super('ownerSelect', inject(ElementRef), inject(Injector)); }
}

// the Angular form: the user data is bound with a plain interpolation
@Component({
  selector: 'task-form',
  imports: [OwnerSelect],
  template: `<owner-select [opts]="opts()">
               <option value="">Current owner: {{ owner() }}</option>
             </owner-select>`,
})
class TaskForm { owner = input(''); opts = input<string[]>([]); }
```

With this snippet in a hybrid page (the stored owner arrives first, the options a moment later),
`tools/check.mjs` on Chrome 156.0.8078.79 counts 4 alerts per load on 22.3.2, three loads, and the
select shows `Current owner:` with nothing after it. 21.2.27 gives the same count. The pure
AngularJS page, which renders the same value through an ordinary `{{ }}`, shows it as text and never
alerts.

Why it is rare: `ngOptions` is `terminal`, so AngularJS doesn't compile the select's children, and
it only looks for the placeholder among the select's direct children. That forces `ng-transclude`
onto the `<select>` itself, which people don't write. The usual way to make a placeholder configurable is
a binding (`{placeholder: '@'}` with `<option value="">{{$ctrl.placeholder}}</option>`). A census of
22 hybrid apps found the shape in 0 of 190 files that use `ng-options`. The `$compile` call itself
is AngularJS's (`ngOptions`, line 32750), and AngularJS alone also executes if application code
writes the data into that option while linking. With an ordinary `{{ }}` binding, as here, it does
not. What the snippet shows is that the bridge also hands rendered output to AngularJS through
transclusion, with no writer on the page.

`$compile(selectCtrl.emptyOption)` is the only link-time `$compile` in AngularJS 1.8.3 that can
receive the nodes the bridge passes to transclusion, and fifteen widely used component libraries add
none. `md-chips` and `md-tabs` capture and recompile content the same way, but under a facade they
capture nothing, because `prepareTransclusion()` empties the host before `compileTemplate()` runs the
legacy template function. That order is incidental, not a safeguard.

## Why the application is not at fault

The AngularJS 1.8.3 security guide
([`security.ngdoc`](https://github.com/angular/angular.js/blob/v1.8.3/docs/content/guide/security.ngdoc)):

> "If an attacker has access to control AngularJS templates or expressions, they can exploit an
> AngularJS application via an XSS attack, regardless of the version."

Its rules are all about what the application does: don't generate templates on the server from user
content, don't pass user content to `$compile`, `$parse`, `$interpolate`, `$watch`, `$eval` or
`$apply`, don't mark it safe with `$sce.trustAsHtml`. These apps do none of that. The bridge makes
the `$compile` call for them, on DOM the browser had just written. Templates stay trusted
developer code: every template here is a static string in the source, and the attacker controls
only a stored value.

Angular's security guide
([`security.md#L40`](https://github.com/angular/angular/blob/v22.3.2/adev/src/content/guide/security.md?plain=1#L40))
says: "When a value is inserted into the DOM from a template binding, or interpolation, Angular
sanitizes and escapes untrusted values." In cases 1 to 3 the value was inserted by an Angular `{{ }}`
and escaped, in case 4 by Lit's text binding. Every page shows it as text, and it still ran.

The published advisory for the other direction already treats a writer like these as part of the
attack, not as the application's fault. GHSA-xv7p-c2jx-4fj7 covers application hooks that write user
data into the host "(even via safe DOM text APIs such as `$element.text()` or `textContent`)". The
review of its fix, PR #72235, describes the vector the same way: "compiling runtime mutations is the
CSTI vector this fixes"
([discussion](https://github.com/angular/angular/pull/72235#discussion_r4737856802)). Here the
runtime mutations come from an Angular Element, a web component or the browser, and the bridge
compiles them.

The Angular docs also anticipate Angular Elements inside AngularJS templates: the Elements guide's
note on `disconnect()`
([`elements.md#L167`](https://github.com/angular/angular/blob/v22.3.2/adev/src/content/guide/elements.md?plain=1#L167))
lists "Rendering a component in an `ng-if` or `ng-repeat` in AngularJS" as a case to watch for. That
is the setup of case 1.

## Scope

- Being connected while the template is parsed is what separates the bridge from AngularJS. When
  AngularJS compiles a component template under `ng-if` or `ng-repeat`, it works on detached nodes,
  so custom elements in it aren't connected, and `<selectedcontent>` isn't in a select, until after
  the compile. That is why the four controls are 0, case 4's included: there the widget is never
  connected while the template is being compiled, so its write comes too late to be compiled.
  Through the bridge the order is reversed, because the parse happens in the live host first: the
  widget is already connected, and its write is still early enough. The detached template that
  protects pure AngularJS is the very thing that holds the text until the hybrid page compiles it.
  `ng-include` and `ng-view` are the exception: they write their template into a live element and
  compile it there, and an `ng-include` version of case 1 fires in pure AngularJS too. These cases
  use neither: their legacy markup is component templates, which the controls put under `ng-if` or
  `ng-repeat`.
- This repo covers the upgrade direction only: `UpgradeComponent`, `UpgradeHelper.compileHtml` and
  `UpgradeHelper.prepareTransclusion`. The apps use `downgradeComponent()` only to put the migrated
  component in the AngularJS page, with no content inside it, so the downgrade direction's content
  compile is not exercised and is not covered here.
- Case 3 needs a browser with customizable `<select>`. On Chrome 156.0.8078.79 the copy happens
  without any CSS. A browser without customizable `<select>` can't run that case.
- Only tested in Chrome. The writers in cases 1, 2 and 4 are code, not browser features, so no
  engine difference is expected.
- Hybrid applications are mostly private, and no public one with a complete chain was found. Each
  piece is documented: facades in the upgrade guide, Angular Elements in AngularJS templates in the
  Elements guide, light DOM in Lit's `createRenderRoot`, `<selectedcontent>` in the HTML standard.
- `@angular/upgrade` is in maintenance mode but still takes security fixes ("We will not be accepting
  any new features or bug fixes other than security fixes",
  [`README.md#L3`](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/README.md?plain=1#L3)).
  It had about 499,000 npm downloads in the month to 2026-12-04.

## Where the fix landed

The two published advisories for this class, GHSA-ffj9-42qx-f38h and GHSA-xv7p-c2jx-4fj7, are both
about the downgrade direction. PR #72235 (`fix(upgrade): capture downgraded component template
contents during compile`, merged 2026-12-01) is the fix for GHSA-xv7p-c2jx-4fj7 and shipped in
22.3.2, 21.2.27 and 20.3.36. Its only source change is in `downgrade_component.ts`; the other two
files are specs. `upgrade_helper.ts` and `upgrade_component.ts` are byte-identical in `v22.3.0`,
`v22.3.2`, `v21.2.27` and `main`, which is why these cases measure the same before and after the
fix: their sink is `UpgradeHelper.compileHtml`, reached from `UpgradeComponent.ngOnInit`, in the
upgrade direction.

| What                                         | Where                                                                                                                                                                                        |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| live parse, then compile                     | [`upgrade_helper.ts#L253-L256`](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/src/common/src/upgrade_helper.ts#L253-L256)                                                 |
| the live host                                | [`upgrade_helper.ts#L68`](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/src/common/src/upgrade_helper.ts#L68)                                                             |
| entry point                                  | [`upgrade_component.ts#L127-L130`](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/static/src/upgrade_component.ts#L127-L130)                                               |
| rendered nodes handed to transclusion        | [`upgrade_helper.ts#L154-L165`](https://github.com/angular/angular/blob/v22.3.2/packages/upgrade/src/common/src/upgrade_helper.ts#L154-L165)                                                 |
| Angular Elements renders on connect          | [`component-factory-strategy.ts`](https://github.com/angular/angular/blob/v22.3.2/packages/elements/src/component-factory-strategy.ts) (`connect` → `initializeComponent` → `detectChanges`) |
| AngularJS writes templates on detached nodes | [`compile.js`](https://github.com/angular/angular.js/blob/v1.8.3/src/ng/compile.js) (`applyDirectivesToNode`, `$compileNode.html(directiveValue)`)                                           |
| the facade pattern                           | upgrade guide, *Using AngularJS Component Directives from Angular Code*; [`module.ts`](https://github.com/angular/angular/blob/v22.3.2/packages/examples/upgrade/static/ts/full/module.ts)   |
| prior advisories, same class (CWE-79)        | GHSA-ffj9-42qx-f38h, GHSA-xv7p-c2jx-4fj7                                                                                                                                                     |
| the merged fix and its review                | [angular/angular#72235](https://github.com/angular/angular/pull/72235), [discussion](https://github.com/angular/angular/pull/72235#discussion_r4737856802)                                   |
