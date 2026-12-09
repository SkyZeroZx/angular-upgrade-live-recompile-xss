import type {DocService} from '../angular/doc.service';

// Legacy page: loads the document with $http, publishes the owner to Angular, then shows the
// migrated panel.
export const labPage = {
  template: `
    <h1>Docs portal</h1>
    <p class="hint">
      The owner is a plain text field, saved by whoever created the document. The page only ever
      shows it as text.
    </p>
    <panel-ng [doc]="$ctrl.doc"></panel-ng>`,
  controller: [
    '$http',
    'docService',
    function (this: any, $http: any, docService: DocService) {
      this.$onInit = () => {
        $http.get('http://localhost:3000/api/doc.json').then((res: any) => {
          // Publish to Angular, then render the legacy card.
          docService.doc.set({owner: res.data.name});
          this.doc = res.data;
        });
      };
    },
  ],
};
