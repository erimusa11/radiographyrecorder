import { Children, type ReactNode, type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Animated,
  Keyboard,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

export interface PagerHandle {
  /** Slides to a page (what a tab press does). */
  goTo: (page: number) => void;
  /** Puts the pages back where they belong if the phone moved them (for example after another screen was shown on top). */
  sync: () => void;
}

type Props = {
  children: ReactNode;
  /** The page that is showing now. Only used to hide the other pages from screen readers. */
  page: number;
  /** Called once a swipe or a tab press has brought another page to the front. */
  onPageChange: (page: number) => void;
  /** Written with the scroll position counted in pages (0, 1, 2 ...) while the pages slide, for things that follow the finger. */
  progress: Animated.Value;
  ref?: Ref<PagerHandle>;
};

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/**
 * Pages side by side that slide with a swipe, one page per swipe. It is the phone's own paging ScrollView, so the
 * finger tracking, the momentum and the snapping feel native; vertical lists inside the pages keep scrolling normally.
 */
export function Pager({ children, page, onPageChange, progress, ref }: Props) {
  const pages = Children.toArray(children);
  const count = pages.length;
  const { width: windowWidth } = useWindowDimensions();
  const scroller = useRef<ScrollViewInstance>(null);
  // The size of one page is the size of the pager itself. The height is only known after the first layout.
  const [{ width, height }, setSize] = useState({ width: windowWidth, height: 0 });
  const reported = useRef(0);
  /** The page a tab press is sliding towards; swipes seen on the way are ignored so the tab bar does not flicker. */
  const heading = useRef<number | null>(null);

  function report(next: number) {
    if (next === reported.current) return;
    reported.current = next;
    onPageChange(next);
  }

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const x = event.nativeEvent.contentOffset.x;
    if (width <= 0) return;
    progress.setValue(x / width);
    if (heading.current !== null) {
      if (Math.abs(x - heading.current * width) < 2) heading.current = null;
      return;
    }
    report(clamp(Math.round(x / width), 0, count - 1));
  }

  function settle(event: NativeSyntheticEvent<NativeScrollEvent>) {
    heading.current = null;
    if (width > 0) report(clamp(Math.round(event.nativeEvent.contentOffset.x / width), 0, count - 1));
  }

  function goTo(target: number) {
    const next = clamp(target, 0, count - 1);
    heading.current = next;
    report(next);
    scroller.current?.scrollTo({ x: next * width, animated: true });
    // If the slide never arrives (already there, or the finger stopped it) stop waiting for it.
    setTimeout(() => {
      if (heading.current === next) heading.current = null;
    }, 900);
  }

  function sync() {
    // Not compared with the last scroll position seen: a phone that moved the pages without telling us would go unnoticed.
    if (width > 0) scroller.current?.scrollTo({ x: reported.current * width, animated: false });
  }

  useImperativeHandle(ref, () => ({ goTo, sync }));

  // A new width (the window was resized) moves the pages' left edges, so stay on the same page.
  useEffect(() => {
    scroller.current?.scrollTo({ x: reported.current * width, animated: false });
  }, [width]);

  function handleLayout(event: LayoutChangeEvent) {
    const nextWidth = Math.round(event.nativeEvent.layout.width);
    const nextHeight = Math.round(event.nativeEvent.layout.height);
    if (nextWidth > 0 && (nextWidth !== width || nextHeight !== height)) setSize({ width: nextWidth, height: nextHeight });
  }

  return (
    <ScrollView
      ref={scroller}
      horizontal
      pagingEnabled
      disableIntervalMomentum
      directionalLockEnabled
      bounces={false}
      overScrollMode="never"
      showsHorizontalScrollIndicator={false}
      scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled"
      onLayout={handleLayout}
      onScroll={handleScroll}
      onScrollBeginDrag={() => {
        heading.current = null;
        Keyboard.dismiss();
      }}
      onMomentumScrollEnd={settle}
      style={styles.flex}>
      {pages.map((child, index) => (
        <View
          key={index}
          // A page needs a height of its own so the list inside it is as tall as the pager and scrolls. The phone would
          // stretch the page to this height anyway, but a browser wraps each page of a paging ScrollView and does not.
          style={{ width, height: height > 0 ? height : undefined }}
          aria-hidden={index !== page}>
          {child}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
