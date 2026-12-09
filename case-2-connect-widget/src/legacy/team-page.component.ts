// Legacy team page. It loads the directory and hands it to the migrated list.
export const teamPage = {
  template: `
    <h1>Team</h1>
    <p class="hint">
      Each display name is a plain text field, saved by the user on their own profile. The list
      only ever shows it as text.
    </p>
    <row-list [rows]="$ctrl.users"></row-list>`,
  controller: [
    '$http',
    function (this: any, $http: any) {
      this.$onInit = () => {
        $http.get('http://localhost:3000/api/users').then((res: any) => (this.users = res.data));
      };
    },
  ],
};
