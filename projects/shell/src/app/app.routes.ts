import { Routes } from '@angular/router';
import { HomeComponent } from './home/home.component';
import { RemoteNotesHostComponent } from './remote-notes-host/remote-notes-host.component';

export const routes: Routes = [
  { path: '', component: HomeComponent },
  { path: 'notes', component: RemoteNotesHostComponent },
  { path: '**', redirectTo: '' },
];
