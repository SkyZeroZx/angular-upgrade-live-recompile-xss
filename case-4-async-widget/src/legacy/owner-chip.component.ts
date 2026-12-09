// Legacy chip from before the migration. A static template string: it shows the design system's
// badge once it has loaded the task it is for.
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
