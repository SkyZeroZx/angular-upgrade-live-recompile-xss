// Legacy page. It loads the document and hands it to the migrated panel.
export const docPage = {
  template: `
    <h1>Docs portal</h1>
    <p class="hint">
      The owner is a plain text field, saved by whoever created the document. Nothing on this page
      binds it: the badge fetches it for itself.
    </p>
    <doc-panel [doc]="$ctrl.doc"></doc-panel>`,
  controller: [
    '$http',
    function (this: any, $http: any) {
      this.$onInit = () => {
        $http.get('http://localhost:3003/api/doc.json').then((res: any) => (this.doc = res.data));
      };
    },
  ],
};
