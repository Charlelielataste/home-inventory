import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, Platform, View } from 'react-native';

import { BarcodeScanner } from '@/components/barcode-scanner';
import { ItemCard } from '@/components/item-card';
import { RestockModal } from '@/components/restock-modal';
import { SortModal } from '@/components/sort-modal';
import { DeleteSelectedButton, SelectionBar, useSelection } from '@/components/selection';
import {
  addStock,
  deleteFurniture,
  findScannedItem,
  getFurniture,
  getItem,
  type Item,
  listAllFurniture,
  listItems,
  type Restock,
  updateFurniture,
} from '@/db/queries';
import { categoryHasExpiry, categoryIcon, customIcon, FURNITURE_SUGGESTIONS, furnitureIcon } from '@/lib/catalog';
import { giveFeedback } from '@/lib/feedback';
import { DEFAULT_SORT, describeSort, itemCategory, presentCategories, sortItems, useItemSort } from '@/lib/item-sort';
import { matchesItem, normalize, willBeDeleted } from '@/lib/text';
import { formatNumber, formatStock } from '@/lib/units';
import { useQuery } from '@/lib/use-query';
import {
  Button,
  Chip,
  ChipRow,
  confirm,
  EmptyState,
  HeaderTitle,
  Fab,
  Hint,
  IconButton,
  PromptModal,
  Separator,
  showEditDeleteMenu,
  TextField,
} from '@/ui/components';
import { spacing } from '@/ui/theme';

/** Product of this furniture found by the quick scan, with the items in one pack */
type Scanned = { item: Item; pack: number };

export default function FurnitureScreen() {
  const furnitureId = Number(useLocalSearchParams<{ id: string }>().id);
  const { data, reload, db } = useQuery(
    async (db) => ({
      furniture: await getFurniture(db, furnitureId),
      items: await listItems(db, furnitureId),
    }),
    furnitureId,
  );
  const [filter, setFilter] = useState('');
  const sort = useItemSort();
  const [sorting, setSorting] = useState(false);
  /** Categories chosen with the chips (none = all) */
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  /** Rename modal open, with the furniture names of the house (suggestions), loaded on opening */
  const [renaming, setRenaming] = useState<string[] | null>(null);
  const startRenaming = async () => setRenaming([...new Set((await listAllFurniture(db)).map((f) => f.name))]);
  const [scanning, setScanning] = useState(false);
  /** Result of the last quick scan, shown over the camera */
  const [scanStatus, setScanStatus] = useState<string | null>(null);
  /** iOS: what to open once the camera is fully closed (two modals cannot overlap) */
  const pending = useRef<{ code: string } | { restock: Scanned } | null>(null);
  /** Scanned product that expires: its date is asked (optional) before adding the pack */
  const [restock, setRestock] = useState<Scanned | null>(null);
  /** iOS: camera to open again once the date modal is fully closed */
  const reopenScanner = useRef(false);

  const furniture = data?.furniture;
  const items = data?.items ?? [];
  const q = normalize(filter);
  const categories = presentCategories(items);
  // A category no longer in this furniture (items deleted, moved…) no longer filters
  const shownCategories = categories.filter((c) => picked.has(c));
  const visible = sortItems(
    items.filter(
      (i) => (!q || matchesItem(i, q)) && (!shownCategories.length || shownCategories.includes(itemCategory(i))),
    ),
    sort,
  );
  const togglePicked = (category: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  const customSort = sort.key !== DEFAULT_SORT.key || sort.descending !== DEFAULT_SORT.descending;

  // Only the items shown (filter) can be selected
  const { selected, chosen, done, headerOptions, rowProps } = useSelection(visible, reload);

  const addItem = () => router.push({ pathname: '/item/[id]', params: { id: 'new', furnitureId } });

  /**
   * Quick scan: a product already in this furniture gets one more pack (+1, +6 for a pack
   * of 6) and the camera stays open for the next one; one that expires asks its date first
   * (same date as a card: added there, another one: a card of its own), then the camera opens
   * again. A product not there yet opens the item form, filled in from the barcode.
   */
  const startQuickScan = () => {
    setScanStatus(null);
    setScanning(true);
  };
  const openNewItem = (code: string) =>
    router.push({ pathname: '/item/[id]', params: { id: 'new', furnitureId, barcode: code } });
  const onScannerDismissed = () => {
    const next = pending.current;
    pending.current = null;
    if (next && 'code' in next) openNewItem(next.code);
    else if (next) setRestock(next.restock);
  };
  /** Leaves the camera for something else (the form, the date modal) */
  const leaveScanner = (next: { code: string } | { restock: Scanned }) => {
    setScanning(false);
    if (Platform.OS === 'ios') pending.current = next;
    else if ('code' in next) openNewItem(next.code);
    else setRestock(next.restock);
  };
  const showAdded = async (id: number | null, pack: number) => {
    const item = id === null ? null : await getItem(db, id);
    setScanStatus(item ? `${item.name} : +${pack} → ${formatStock(item, { pieces: true })}` : null);
    reload();
  };
  // The scanner is silent here (`feedback={false}`): one sound per scan, for its outcome
  const onQuickScan = async (code: string) => {
    try {
      const found = await findScannedItem(db, furnitureId, code);
      if (!found) {
        giveFeedback('scan');
        return leaveScanner({ code });
      }
      if (categoryHasExpiry(found.item.category) && !found.item.frozen_at) {
        giveFeedback('scan');
        return leaveScanner({ restock: found });
      }
      await showAdded(await addStock(db, found.item.id, [{ quantity: found.pack }]), found.pack);
      giveFeedback('success');
    } catch {
      // Shown over the camera: a dialog would be hidden behind the modal on iOS
      giveFeedback('error');
      setScanStatus('Impossible d’ajouter ce produit, réessaie.');
    }
  };

  const onRestock = async (parts: Restock[]) => {
    const scanned = restock;
    setRestock(null);
    if (!scanned) return;
    try {
      await showAdded(await addStock(db, scanned.item.id, parts), scanned.pack);
      giveFeedback('success');
    } catch {
      giveFeedback('error');
      setScanStatus('Impossible d’ajouter ce produit, réessaie.');
    }
    // Back to the camera for the next product
    if (Platform.OS === 'ios') reopenScanner.current = true;
    else setScanning(true);
  };
  const onRestockDismissed = () => {
    if (!reopenScanner.current) return;
    reopenScanner.current = false;
    setScanning(true);
  };

  const menu = () =>
    furniture &&
    showEditDeleteMenu(furniture.name, startRenaming, () =>
      confirm(
        `Supprimer « ${furniture.name} » ?`,
        items.length ? `${willBeDeleted(items.length, 'objet')} avec lui.` : '',
        'Supprimer',
        async () => {
          await deleteFurniture(db, furnitureId);
          giveFeedback('delete');
          router.back();
        },
      ),
    );

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={
          headerOptions ?? {
            title: furniture?.name ?? '',
            // The room screen is gone: remind which room this furniture is in
            headerTitle: () => furniture && <HeaderTitle title={furniture.name} subtitle={furniture.room_name} />,
            headerBackVisible: true,
            headerLeft: undefined,
            headerRight: () => <IconButton icon="more" label="Options du rangement" onPress={menu} />,
          }
        }
      />
      {data && items.length === 0 ? (
        <EmptyState
          icon="box"
          title="Rien ici pour l'instant"
          text={furniture ? `Ajoute ce que contient « ${furniture.name} » (${furniture.room_name}).` : undefined}>
          <Button title="Ajouter un objet" onPress={addItem} />
          <Button title="Scanner un produit" icon="barcode" variant="secondary" onPress={startQuickScan} />
        </EmptyState>
      ) : (
        <FlatList
          data={visible}
          extraData={selected}
          keyExtractor={(i) => String(i.id)}
          contentInsetAdjustmentBehavior="automatic"
          ItemSeparatorComponent={Separator}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingTop: spacing.md, paddingBottom: 100 }}
          ListHeaderComponent={
            <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.xs }}>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <TextField
                    value={filter}
                    onChangeText={setFilter}
                    placeholder={items.length > 1 ? `Rechercher parmi les ${items.length} objets…` : 'Rechercher…'}
                    clearButtonMode="while-editing"
                    returnKeyType="search"
                  />
                </View>
                <IconButton
                  icon="sort"
                  variant="outline"
                  label={`Trier les objets (${describeSort(sort)})`}
                  onPress={() => setSorting(true)}
                />
              </View>
              {customSort && <Hint>Tri : {describeSort(sort)}</Hint>}
              {categories.length > 1 && (
                <View style={{ marginTop: spacing.xs }}>
                  <ChipRow>
                    <Chip label="Toutes" selected={!shownCategories.length} onPress={() => setPicked(new Set())} />
                    {categories.map((c) => (
                      <Chip
                        key={c}
                        label={c}
                        icon={categoryIcon(c, null)}
                        selected={shownCategories.includes(c)}
                        onPress={() => togglePicked(c)}
                      />
                    ))}
                  </ChipRow>
                </View>
              )}
            </View>
          }
          ListEmptyComponent={
            q || shownCategories.length ? (
              <Hint style={{ textAlign: 'center', padding: spacing.lg }}>
                {q ? `Aucun objet ne correspond à « ${filter.trim()} »` : 'Aucun objet'}
                {shownCategories.length ? ` dans ${shownCategories.join(', ')}.` : '.'}
              </Hint>
            ) : undefined
          }
          renderItem={({ item }) => <ItemCard item={item} onChanged={reload} {...rowProps(item.id)} />}
        />
      )}
      {selected ? (
        <SelectionBar>
          <DeleteSelectedButton items={chosen} onDone={done} />
        </SelectionBar>
      ) : (
        items.length > 0 && (
          <>
            <Fab secondary icon="barcode" label="Scan rapide : ajouter des produits" onPress={startQuickScan} />
            <Fab label="Ajouter un objet" onPress={addItem} />
          </>
        )
      )}
      <BarcodeScanner
        visible={scanning}
        continuous
        feedback={false}
        status={scanStatus}
        hint="Scanne pour ajouter au stock"
        onScanned={onQuickScan}
        onClose={() => setScanning(false)}
        onDismiss={onScannerDismissed}
      />
      <RestockModal
        visible={!!restock}
        title={restock ? `${formatNumber(restock.pack)} × ${restock.item.name}` : ''}
        bought={restock?.pack ?? 1}
        onDone={onRestock}
        onClose={() => setRestock(null)}
        onDismiss={onRestockDismissed}
      />
      <SortModal visible={sorting} sort={sort} onClose={() => setSorting(false)} />
      <PromptModal
        visible={!!renaming}
        title="Modifier le rangement"
        initialValue={furniture?.name}
        initialIcon={customIcon(furniture?.icon)}
        placeholder="Ex : Frigo"
        suggestions={[...(renaming ?? []), ...FURNITURE_SUGGESTIONS]}
        defaultIcon={furnitureIcon}
        onSubmit={async (name, icon) => {
          // Closed first: a second tap while saving must not submit again
          setRenaming(null);
          await updateFurniture(db, furnitureId, name, icon);
          reload();
        }}
        onClose={() => setRenaming(null)}
      />
    </View>
  );
}
