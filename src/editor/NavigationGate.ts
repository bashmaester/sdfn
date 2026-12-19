/** Keeps orbit disabled for the lifetime of an object or gizmo pointer gesture. */
export type PointerTarget = 'empty' | 'object' | 'gizmo' | 'wHandle';

export class NavigationGate {
  private active: { pointerId: number; previousEnabled: boolean; target: PointerTarget } | null = null;

  constructor(private controls: { enabled: boolean }) {}

  begin(pointerId: number, button: number, target: PointerTarget): boolean {
    if (button !== 0 || this.active || target === 'empty') return false;
    this.active = { pointerId, previousEnabled: this.controls.enabled, target };
    this.controls.enabled = false;
    return true;
  }

  target(pointerId: number): PointerTarget | null {
    return this.active?.pointerId === pointerId ? this.active.target : null;
  }

  end(pointerId: number): void {
    if (this.active?.pointerId !== pointerId) return;
    this.controls.enabled = this.active.previousEnabled;
    this.active = null;
  }

  dispose(): void {
    if (this.active) this.end(this.active.pointerId);
  }
}
