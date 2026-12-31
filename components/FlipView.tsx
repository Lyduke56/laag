import { Component, createRef, type ReactNode } from 'react';
import { calm, EASE } from '@/lib/motion';

type Props = { children: ReactNode; /** Changes with the screen; the view then starts at the top. */ screen: string; /** Which side new items come from: -1, 0 or 1. */ from: number; onScreen: (el: HTMLElement) => void };
type Rects = Map<string, DOMRect>;
/**
 * Glides everything marked data-key from where it was to where it is, and fades new items in one after another.
 * A class, because only getSnapshotBeforeUpdate can measure the page just before React changes it.
 */
export class FlipView extends Component<Props> {
  private root = createRef<HTMLDivElement>();
  private items = () => [...this.root.current!.querySelectorAll<HTMLElement>('[data-key]')].filter(e => !e.parentElement?.closest('[data-key]'));

  componentDidMount() { this.play(new Map()); this.props.onScreen(this.root.current!); }
  getSnapshotBeforeUpdate(was: Props): Rects {
    if (was.screen !== this.props.screen) this.root.current!.scrollTop = 0;
    return new Map(calm ? [] : this.items().map(e => [e.dataset.key!, e.getBoundingClientRect()]));
  }
  componentDidUpdate(was: Props, _: unknown, rects: Rects) { this.play(rects); if (was.screen !== this.props.screen) this.props.onScreen(this.root.current!); }

  private play(was: Rects) {
    if (calm) return;
    const { from } = this.props; let n = 0;
    for (const e of this.items()) {
      const a = was.get(e.dataset.key!), b = e.getBoundingClientRect();
      if (a) {
        const dx = a.left - b.left, dy = a.top - b.top;
        if (Math.abs(dx) + Math.abs(dy) > 1) e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 420, easing: EASE });
      } else if (b.top < innerHeight + 200) {
        e.animate([{ opacity: 0, transform: `translate(${from * 36}px,${from ? 0 : 14}px)` }, { opacity: 1, transform: 'none' }], { duration: 460, delay: Math.min(n++, 10) * 38, easing: EASE, fill: 'backwards' });
      }
    }
  }
  render() { return <div id="view" ref={this.root}>{this.props.children}</div>; }
}
