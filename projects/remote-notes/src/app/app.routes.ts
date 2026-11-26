import { Routes } from '@angular/router';
import { NotesComponent } from './notes/notes.component';

export const routes: Routes = [
  { path: '', component: NotesComponent },
  { path: '**', redirectTo: '' },
];
