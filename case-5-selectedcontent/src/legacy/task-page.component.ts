// Legacy task page. It just shows the migrated owner field.
export const taskPage = {
  template: `
    <h1>Task</h1>
    <p class="hint">
      The owner list comes from the directory. Each display name is a plain text field that the
      user saved on their own profile, and the field only ever shows it as an option label.
    </p>
    <owner-field></owner-field>`,
};
