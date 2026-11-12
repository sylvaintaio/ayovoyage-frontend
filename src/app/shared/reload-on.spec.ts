import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { reloadOn } from './reload-on';

describe('reloadOn', () => {
  it('recharge quand le paramètre change, jamais à cause de la réponse', () => {
    const id = signal('a');
    const data = signal<string | null>(null);
    const calls: string[] = [];
    TestBed.runInInjectionContext(() =>
      reloadOn(
        () => id(),
        (v) => {
          // Le chargement lit et modifie l'état de la page : ne doit pas relancer de chargement.
          calls.push(`${v}:${data() ?? '-'}`);
          data.set('réponse ' + v);
        },
      ),
    );
    TestBed.tick();
    TestBed.tick();
    expect(calls).toEqual(['a:-']);
    id.set('b');
    TestBed.tick();
    TestBed.tick();
    expect(calls).toEqual(['a:-', 'b:réponse a']);
  });
});
