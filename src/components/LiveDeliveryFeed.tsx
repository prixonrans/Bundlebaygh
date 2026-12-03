import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, X } from 'lucide-react';
import { DataBundle, MobileNetwork } from '../types';

interface LiveDeliveryFeedProps {
  products: DataBundle[];
  networkStatus: {
    mtnEnabled: boolean;
    telecelEnabled: boolean;
    atEnabled: boolean;
  };
  disabled?: boolean;
}

const GHANA_BUYER_NAMES = [
  'Kwame Mensah',
  'Abena Osei',
  'Kofi Boateng',
  'Efua Addo',
  'Yaw Frimpong',
  'Akua Sarpong',
  'Kojo Asante',
  'Esi Arthur',
  'Fiifi Quaye',
  'Maame Serwaa',
  'Nana Kyei',
  'Adjoa Gyamfi',
  'Kweku Baako',
  'Afia Nyarko',
  'Nii Armah',
  'Mansa Tetteh',
  'Osei Bonsu',
  'Priscilla Amoah',
  'Emmanuel Darko',
  'Benedicta Owusu',
  'Richmond Appiah',
  'Selina Agyemang',
  'Derrick Yeboah',
  'Vera Antwi',
  'Desmond Koranteng',
  'Millicent Baffour',
  'Kelvin Opoku',
  'Gifty Ofori',
  'Isaac Adusei',
  'Faustina Acquah',
  'Benjamin Danso',
  'Lydia Sackey',
  'Bright Amponsah',
  'Cynthia Kumi',
  'Godwin Larbi',
  'Portia Nartey',
  'Sylvester Tuffour',
  'Comfort Adjei',
  'Ernestina Tagoe',
  'Andrews Quansah',
  'Abigail Cudjoe',
  'Francis Mireku',
  'Hannah Ocran',
  'Ebenezer Anane',
  'Joyce Donkor',
  'Samuel Agyapong',
  'Gloria Quartey',
  'Raphael Twum',
  'Beatrice Hammond',
  'Daniel Asamoah',
  'Naomi Poku',
  'Christian Boadi',
  'Evelyn Sackitey',
  'Matilda Kwakye',
  'Foster Oduro',
  'Belinda Ansah',
  'Stephen Agyarko',
  'Harriet Asiedu',
  'Felix Ohene',
  'Patience Baiden',
  'Victor Kwarteng',
  'Regina Peprah',
  'Joshua Dankwah',
  'Marian Badu',
  'Clement Obeng',
  'Rosemary Asare',
  'Michael Sarfo',
  'Doris Tawiah',
  'Nicholas Oppong',
  'Sandra Abban',
  'Raymond Boakye',
  'Bernice Okyere',
  'Prosper Akuffo',
  'Mercy Nkansah',
  'Gilbert Awuah',
  'Linda Takyi'
];

const GHANA_CITIES = [
  'Accra',
  'Kumasi',
  'Takoradi',
  'Tema',
  'Tamale',
  'Cape Coast',
  'Sunyani',
  'Ho',
  'Koforidua',
  'Kasoa',
  'Tarkwa',
  'Techiman',
  'Obuasi',
  'Winneba'
];

interface StreamItem {
  id: number;
  name: string;
  city: string;
  network: MobileNetwork;
  volumeGb: number;
  deliveredMins: number;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getShortMinuteEta(network: MobileNetwork, volumeGb: number): number {
  if (network === 'AT') {
    return 2 + Math.floor(Math.random() * 4); // 2-5 mins
  }
  if (network === 'Telecel') {
    return 6 + Math.floor(Math.random() * 7); // 6-12 mins
  }
  // MTN concise minute ETA (14-38 mins scaled gently by size)
  const base = volumeGb >= 20 ? 22 : volumeGb >= 10 ? 17 : 13;
  return base + Math.floor(Math.random() * 14);
}

export const LiveDeliveryFeed: React.FC<LiveDeliveryFeedProps> = ({
  products,
  networkStatus,
  disabled = false
}) => {
  const [dismissed, setDismissed] = useState(false);
  const [currentItem, setCurrentItem] = useState<StreamItem | null>(null);
  const nameDeckRef = useRef<string[]>([]);
  const idCounterRef = useRef(0);

  const availableBundles = useMemo(() => {
    const filtered = products.filter((p) => {
      if (!p.inStock) return false;
      if (p.network === 'MTN' && !networkStatus.mtnEnabled) return false;
      if (p.network === 'Telecel' && !networkStatus.telecelEnabled) return false;
      if (p.network === 'AT' && !networkStatus.atEnabled) return false;
      return true;
    });
    return filtered.length > 0 ? filtered : products;
  }, [products, networkStatus]);

  useEffect(() => {
    if (disabled || dismissed || availableBundles.length === 0) return;

    const pullNextName = () => {
      if (nameDeckRef.current.length === 0) {
        nameDeckRef.current = shuffleArray(GHANA_BUYER_NAMES);
      }
      return nameDeckRef.current.pop() || 'Kwame Mensah';
    };

    const emitNextEvent = () => {
      const bundle = availableBundles[Math.floor(Math.random() * availableBundles.length)];
      const name = pullNextName();
      const city = GHANA_CITIES[Math.floor(Math.random() * GHANA_CITIES.length)];
      const deliveredMins = getShortMinuteEta(bundle.network, bundle.volumeGb);
      idCounterRef.current += 1;

      setCurrentItem({
        id: idCounterRef.current,
        name,
        city,
        network: bundle.network,
        volumeGb: bundle.volumeGb,
        deliveredMins
      });
    };

    const initialTimer = setTimeout(emitNextEvent, 1400);
    const cycleInterval = setInterval(emitNextEvent, 5800);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(cycleInterval);
    };
  }, [disabled, dismissed, availableBundles]);

  if (disabled || dismissed || !currentItem) return null;

  const badgeStyle =
    currentItem.network === 'MTN'
      ? 'bg-yellow-400 text-slate-950'
      : currentItem.network === 'Telecel'
      ? 'bg-rose-600 text-white'
      : 'bg-sky-600 text-white';

  return (
    <div
      aria-live="polite"
      className="fixed top-20 right-3 sm:right-5 z-30 max-w-[300px] sm:max-w-[330px] pointer-events-none no-print"
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={currentItem.id}
          initial={{ opacity: 0, x: 28, scale: 0.96 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          className="pointer-events-auto flex items-start gap-2.5 p-3 rounded-2xl border border-sky-200/90 dark:border-slate-700/90 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-lg shadow-sky-950/10 text-xs"
        >
          <div className="w-7 h-7 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
            <CheckCircle2 className="w-4 h-4" />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-slate-950 dark:text-white truncate">
                {currentItem.name}{' '}
                <span className="font-normal text-slate-500 dark:text-slate-400">
                  ({currentItem.city})
                </span>
              </p>
              <button
                type="button"
                onClick={() => setDismissed(true)}
                aria-label="Hide live order feed"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              <span>just bought</span>
              <span
                data-carrier-badge="true"
                className={`px-1.5 py-0.5 rounded font-bold text-[10px] leading-none ${badgeStyle}`}
              >
                {currentItem.volumeGb}GB {currentItem.network}
              </span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
                · delivered in {currentItem.deliveredMins} mins
              </span>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
