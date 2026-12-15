import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler } from 'react-native';

import { HudBar } from '@/components/ui/HudBar';
import { Pager, type PagerHandle } from '@/components/ui/Pager';
import { Screen } from '@/components/ui/Screen';
import { TabBar, type TabKey } from '@/components/ui/TabBar';
import { RecordsPage } from '@/screens/RecordsPage';
import { ReportsPage } from '@/screens/ReportsPage';
import { type StockTable, StockPage } from '@/screens/StockPage';

/**
 * The three main tabs as pages side by side, in this order. "Stoku" is two pages (the stock table and the buy list),
 * so swiping goes Pacientët, Raporte, Stoku, Lista për t'u blerë and back.
 */
const TAB_OF_PAGE: readonly TabKey[] = ['records', 'reports', 'stock', 'stock'];
const STOCK_PAGE = { stock: 2, buy: 3 } as const;

export default function MainTabs() {
  const [page, setPage] = useState(0);
  const [progress] = useState(() => new Animated.Value(0));
  const pager = useRef<PagerHandle>(null);
  /** The same page number as `page`, for the back button, so the focus effect below does not depend on it. */
  const currentPage = useRef(0);
  /** Pressing "Stoku" returns to the table that was open last. */
  const lastStockPage = useRef<number>(STOCK_PAGE.stock);

  // The marker under the tabs follows the swipe: both stock pages sit under the same tab.
  const tabProgress = useMemo(
    () => progress.interpolate({ inputRange: TAB_OF_PAGE.map((_, i) => i), outputRange: TAB_OF_PAGE.map((tab) => ['records', 'reports', 'stock'].indexOf(tab)), extrapolate: 'clamp' }),
    [progress],
  );

  function handlePageChange(next: number) {
    currentPage.current = next;
    setPage(next);
    if (next >= STOCK_PAGE.stock) lastStockPage.current = next;
  }

  function openTab(key: TabKey) {
    pager.current?.goTo(key === 'records' ? 0 : key === 'reports' ? 1 : lastStockPage.current);
  }

  // Runs when this screen comes to the front (and not again on every swipe, which would move the pages under the finger).
  useFocusEffect(
    useCallback(() => {
      // Back from another screen: the phone may have moved the pages while this one was covered.
      pager.current?.sync();
      // Android's back button goes to the first tab before it leaves the app. Only while this screen is in front.
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (currentPage.current === 0) return false;
        pager.current?.goTo(0);
        return true;
      });
      return () => subscription.remove();
    }, []),
  );

  return (
    <Screen bottomInset={false}>
      <HudBar />
      <Pager ref={pager} page={page} onPageChange={handlePageChange} progress={progress}>
        <RecordsPage />
        <ReportsPage active={page === 1} />
        <StockPage table="stock" active={page === STOCK_PAGE.stock} onTableChange={(table: StockTable) => pager.current?.goTo(STOCK_PAGE[table])} />
        <StockPage table="buy" active={page === STOCK_PAGE.buy} onTableChange={(table: StockTable) => pager.current?.goTo(STOCK_PAGE[table])} />
      </Pager>
      <TabBar active={TAB_OF_PAGE[page]} onChange={openTab} progress={tabProgress} />
    </Screen>
  );
}
