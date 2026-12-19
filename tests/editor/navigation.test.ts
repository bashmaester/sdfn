import { describe, expect, it } from 'vitest';
import { NavigationGate } from '../../src/editor/NavigationGate';

describe('viewport navigation arbitration', () => {
  it.each(['gizmo', 'object', 'wHandle'] as const)('blocks orbit during a %s gesture', target => {
    const controls = { enabled: true };
    const gate = new NavigationGate(controls);
    expect(gate.begin(5, 0, target)).toBe(true);
    expect(controls.enabled).toBe(false);
    expect(gate.target(5)).toBe(target);
    gate.end(5);
    expect(controls.enabled).toBe(true);
    expect(gate.target(5)).toBeNull();
  });

  it('allows empty-space orbit and non-primary navigation', () => {
    const controls = { enabled: true };
    const gate = new NavigationGate(controls);
    expect(gate.begin(1, 0, 'empty')).toBe(false);
    expect(gate.begin(1, 1, 'gizmo')).toBe(false);
    expect(gate.begin(1, 2, 'object')).toBe(false);
    expect(controls.enabled).toBe(true);
  });

  it('ignores unrelated pointers and restores the previous enabled state', () => {
    const controls = { enabled: false };
    const gate = new NavigationGate(controls);
    gate.begin(7, 0, 'gizmo');
    expect(gate.begin(8, 0, 'object')).toBe(false);
    gate.end(8);
    expect(gate.target(7)).toBe('gizmo');
    gate.dispose();
    expect(controls.enabled).toBe(false);
    expect(gate.target(7)).toBeNull();
  });
});
