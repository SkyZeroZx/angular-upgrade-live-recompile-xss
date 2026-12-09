import {Component, signal} from '@angular/core';

interface User {
  id: string;
  name: string;
}

// A customizable <select>: the browser copies the selected <option>'s content into
// <selectedcontent>. The legacy chip is reused inside the select's button.
@Component({
  selector: 'owner-field',
  standalone: false,
  template: `
    <label>
      Owner
      <select (change)="ownerId.set($any($event.target).value)">
        <button>
          @if (showChip()) {
            <owner-chip></owner-chip>
          }
        </button>
        @for (u of users(); track u.id) {
          <option [value]="u.id" [selected]="u.id === ownerId()">{{ u.name }}</option>
        }
      </select>
    </label>
  `,
})
export class OwnerFieldComponent {
  users = signal<User[]>([]);
  ownerId = signal('');
  showChip = signal(false);

  async ngOnInit() {
    // The directory. Option labels are rendered with {{ u.name }}, so they are escaped text.
    this.users.set(await (await fetch('http://localhost:3000/api/users')).json());

    // Then the task arrives and selects its owner.
    const task = await (await fetch('http://localhost:3000/api/task.json')).json();
    this.ownerId.set(task.ownerId);

    // One change-detection pass later the chip is shown.
    await new Promise((resolve) => setTimeout(resolve, 50));
    this.showChip.set(true);
  }
}
