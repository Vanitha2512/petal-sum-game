// App.tsx
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Animated,
  Easing,
  SafeAreaView,
  Platform,
  Dimensions,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Audio } from "expo-av";

/* ================== Soft Pastel (C1) Number Sum Puzzle ================== */

type CellModel = {
  id: number;
  value: number | null;
  removing?: boolean;
  dropping?: boolean;
};

const SCREEN_W = Dimensions.get("window").width;

/* ---------------------- Utilities ---------------------- */
const indexToRC = (index: number, size: number) => ({ r: Math.floor(index / size), c: index % size });

// ---------- REPLACED adjacency check: use direct row/col comparison ----------
const areAdjacent = (a: number, b: number, size: number) => {
  const ar = Math.floor(a / size);
  const ac = a % size;
  const br = Math.floor(b / size);
  const bc = b % size;

  // horizontal neighbor or vertical neighbor
  return (ar === br && Math.abs(ac - bc) === 1) || (ac === bc && Math.abs(ar - br) === 1);
};
// ---------------------------------------------------------------------------

const sumCells = (cells: CellModel[], indices: number[]) =>
  indices.reduce((s, i) => s + (cells[i].value ?? 0), 0);

/* ---------------------- Particle util ---------------------- */
type Particle = {
  id: number;
  animX: Animated.Value;
  animY: Animated.Value;
  animOpacity: Animated.Value;
  color: string;
  size: number;
};
function randomColor() {
  const palette = ["#FFD6E8", "#E8D7FF", "#FFE9C8", "#C6F7E2", "#FDE2F1"];
  return palette[Math.floor(Math.random() * palette.length)];
}
function spawnParticles(n = 18) {
  const parts: Particle[] = [];
  for (let i = 0; i < n; i++) {
    parts.push({
      id: i + Date.now(),
      animX: new Animated.Value(0),
      animY: new Animated.Value(0),
      animOpacity: new Animated.Value(1),
      color: randomColor(),
      size: 6 + Math.round(Math.random() * 8),
    });
  }
  return parts;
}

/* ---------------------- Cell Component ---------------------- */
function Cell({
  model,
  size,
  selected,
  onPress,
  onRemoveComplete,
  shakeSignal,
}: {
  model: CellModel;
  size: number;
  selected: boolean;
  onPress: () => void;
  onRemoveComplete: (id: number) => void;
  shakeSignal: number;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const sel = useRef(new Animated.Value(0)).current;
  const dropY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(sel, {
      toValue: selected ? 1 : 0,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();

    if (selected && !model.removing) {
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.08, duration: 110, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 110, useNativeDriver: true }),
      ]).start();
    }
  }, [selected]);

  useEffect(() => {
    if (model.removing) {
      Animated.sequence([
        Animated.timing(scale, {
          toValue: 1.45,
          duration: 220,
          easing: Easing.out(Easing.exp),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 0.01,
          duration: 300,
          easing: Easing.in(Easing.exp),
          useNativeDriver: true,
        }),
      ]).start(() => onRemoveComplete(model.id));
    }
  }, [model.removing]);

  useEffect(() => {
    if (model.dropping) {
      dropY.setValue(-24);
      scale.setValue(0.86);
      Animated.parallel([
        Animated.timing(dropY, { toValue: 0, duration: 340, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 340, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]).start();
    }
  }, [model.dropping]);

  const prevShake = useRef(0);
  useEffect(() => {
    if (shakeSignal !== prevShake.current && selected) {
      Animated.sequence([
        Animated.timing(shake, { toValue: 1, duration: 60, useNativeDriver: true }),
        Animated.timing(shake, { toValue: -1, duration: 60, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0, duration: 40, useNativeDriver: true }),
      ]).start();
    }
    prevShake.current = shakeSignal;
  }, [shakeSignal]);

  if (model.value === null) {
    return <View style={[styles.cell, { width: size, height: size, backgroundColor: "#F7EEF9" }]} />;
  }

  const translateX = shake.interpolate({ inputRange: [-1, 1], outputRange: [-8, 8] });
  const background = sel.interpolate({
    inputRange: [0, 1],
    outputRange: ["#FFEFF6", "#FFD6E8"],
  }) as any;

  return (
    <Pressable onPress={onPress} android_ripple={null} style={{ margin: 8 }}>
      <Animated.View
        style={[
          styles.cell,
          {
            width: size,
            height: size,
            transform: [{ translateX }, { translateY: dropY }, { scale }],
            backgroundColor: background,
          },
        ]}
      >
        <Text style={styles.cellText}>{model.value}</Text>
      </Animated.View>
    </Pressable>
  );
}

/* ---------------------- Grid ---------------------- */
function Grid({
  size,
  models,
  selectedIndices,
  onCellPress,
  onRemoveComplete,
  shakeSignal,
}: {
  size: number;
  models: CellModel[];
  selectedIndices: number[];
  onCellPress: (index: number) => void;
  onRemoveComplete: (id: number) => void;
  shakeSignal: number;
}) {
  const tilePadding = 8;
  const maxWidth = Math.min(SCREEN_W - 40, 380);
  const cellSize = Math.max(56, Math.floor((maxWidth - (size + 1) * tilePadding) / size));

  return (
    <View style={{ alignItems: "center", marginTop: 6 }}>
      <View style={{ width: (cellSize + tilePadding) * size }}>
        <View style={styles.gridRowWrap}>
          {models.map((m, idx) => (
            <Cell
              key={m.id}
              model={m}
              size={cellSize}
              selected={selectedIndices.includes(idx)}
              onPress={() => onCellPress(idx)}
              onRemoveComplete={onRemoveComplete}
              shakeSignal={shakeSignal}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

/* -------------------- Game Component -------------------- */
export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <MainGame />
    </GestureHandlerRootView>
  );
}

function MainGame() {
  const N = 5;
  const makeInitial = (size: number) =>
    Array.from({ length: size * size }).map((_, i) => ({ id: i, value: Math.floor(Math.random() * 9) + 1 } as CellModel));

  const [cells, setCells] = useState<CellModel[]>(() => makeInitial(N));
  const [selected, setSelected] = useState<number[]>([]);
  const [shakeSignal, setShakeSignal] = useState<number>(0);
  const [target, setTarget] = useState<number>(() => randomTarget(cells, N));
  const [particles, setParticles] = useState<Particle[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const particleCenter = useRef({ x: SCREEN_W / 2, y: 220 });

  /* ---------- Audio (expo-av) ---------- */
  const successRef = useRef<Audio.Sound | null>(null);
  const errorRef = useRef<Audio.Sound | null>(null);
  useEffect(() => {
    (async () => {
      try {
        const s = new Audio.Sound();
        const e = new Audio.Sound();
        await s.loadAsync(require("./assets/success.mp3"));
        await e.loadAsync(require("./assets/error.mp3"));
        successRef.current = s;
        errorRef.current = e;
      } catch (err) {
        console.warn("Audio load failed (ensure assets/success.mp3 and error.mp3 exist).", err);
      }
    })();
    return () => {
      (async () => {
        try {
          await successRef.current?.unloadAsync();
          await errorRef.current?.unloadAsync();
        } catch {}
      })();
    };
  }, []);

  const playSuccess = async () => {
    try { await successRef.current?.replayAsync(); } catch {}
  };
  const playError = async () => {
    try { await errorRef.current?.replayAsync(); } catch {}
  };

  useEffect(() => { setTarget(randomTarget(cells, N)); }, []);

  /* ---------------- FIXED press handler: uses areAdjacent ---------------- */
  const onPressCell = (index: number) => {
    const cell = cells[index];
    if (!cell || cell.value === null) return;

    // first selection
    if (selected.length === 0) {
      setSelected([index]);
      return;
    }

    const last = selected[selected.length - 1];

    // tapping an already-selected cell: only allow deselecting the last
    if (selected.includes(index)) {
      if (index === last) {
        setSelected((s) => s.slice(0, -1));
      }
      return;
    }

    // REQUIRE adjacency to last selected (row/col)
    if (!areAdjacent(last, index, N)) {
      setShakeSignal((s) => s + 1);
      playError();
      return;
    }

    // Append to selection (allow any length)
    setSelected((s) => [...s, index]);
  };
  /* ------------------------------------------------------------------------ */

  const checkSelection = () => {
    const s = selected.slice();
    if (s.length === 0) return;
    const total = sumCells(cells, s);
    if (total === target) {
      playSuccess();
      setCells((prev) => prev.map((c, i) => (s.includes(i) ? { ...c, removing: true } : c)));
      spawnAndAnimateParticles();
      setSelected([]);
    } else {
      playError();
      setShakeSignal((p) => p + 1);
      setSelected([]);
      setTarget(randomTarget(cells, N));
    }
  };

  const onRemoveComplete = (id: number) => {
    setCells((prev) => {
      const updated = prev.map((c) => (c.id === id ? { ...c, value: null, removing: false } : c));
      const anyRemoving = updated.some((c) => c.removing);
      if (!anyRemoving) {
        setTimeout(() => {
          const after = applyGravityAndRefill(updated, N);
          setCells(after);
          setTimeout(() => {
            setCells((cur) => cur.map((x) => ({ ...x, dropping: false })));
            setTarget(randomTarget(after, N));
          }, 420);
        }, 120);
      }
      return updated;
    });
  };

  const resetGame = () => {
    const g = makeInitial(N);
    setCells(g); setSelected([]); setTarget(randomTarget(g, N));
  };

  const refill = () => {
    setCells((prev) => prev.map((c) => (c.value === null ? { ...c, value: Math.floor(Math.random() * 9) + 1, dropping: true } : c)));
    setTimeout(() => setCells((cur) => cur.map((x) => ({ ...x, dropping: false }))), 420);
  };

  /* ---------------- Particle burst ---------------- */
  const spawnAndAnimateParticles = (count = 20) => {
    const newParts = spawnParticles(count);
    particlesRef.current = newParts;
    setParticles(newParts);
    newParts.forEach((p, idx) => {
      const angle = (Math.PI * 2 * idx) / newParts.length + (Math.random() - 0.5) * 0.6;
      const dist = 40 + Math.random() * 90;
      const vx = Math.cos(angle) * dist;
      const vy = Math.sin(angle) * dist - 12;
      Animated.parallel([
        Animated.timing(p.animX, { toValue: vx, duration: 600 + Math.random() * 240, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(p.animY, { toValue: vy, duration: 600 + Math.random() * 240, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(p.animOpacity, { toValue: 0, duration: 640 + Math.random() * 200, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]).start(() => { if (idx === newParts.length - 1) setTimeout(() => setParticles([]), 220); });
    });
  };

  /* ---------------- Render ---------------- */
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.appName}>Petal Sum</Text>
        <Text style={styles.subTitle}>Tap contiguous tiles to make the target</Text>
      </View>

      <View style={styles.targetWrap}>
        <View style={styles.targetCard}>
          <Text style={styles.targetLabel}>TARGET</Text>
          <Text style={styles.targetNumber}>{target}</Text>
        </View>
      </View>

      <Grid size={N} models={cells} selectedIndices={selected} onCellPress={onPressCell} onRemoveComplete={onRemoveComplete} shakeSignal={shakeSignal} />

      <View style={styles.controlsRow}>
        <Pressable style={styles.primaryBtn} onPress={checkSelection} android_ripple={null}>
          <Text style={styles.primaryBtnText}>Check</Text>
        </Pressable>

        <Pressable style={styles.ghostBtn} onPress={() => setSelected([])} android_ripple={null}>
          <Text style={styles.ghostBtnText}>Clear</Text>
        </Pressable>

        <Pressable style={styles.ghostBtn} onPress={refill} android_ripple={null}>
          <Text style={styles.ghostBtnText}>Refill</Text>
        </Pressable>
      </View>

      <Pressable style={styles.dangerBtn} onPress={resetGame} android_ripple={null}>
        <Text style={styles.dangerBtnText}>Reset</Text>
      </Pressable>

      <Text style={styles.tips}>
        Tip: The grid size can be changed in code (N = {N}). Use contiguous horizontal/vertical tiles only.
      </Text>

      {particles.map((p) => (
        <Animated.View
          key={p.id}
          pointerEvents="none"
          style={{
            position: "absolute",
            left: particleCenter.current.x - p.size / 2,
            top: particleCenter.current.y - p.size / 2,
            transform: [{ translateX: p.animX }, { translateY: p.animY }],
            opacity: p.animOpacity,
          }}
        >
          <View style={{ width: p.size, height: p.size, borderRadius: p.size / 2, backgroundColor: p.color, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 4 }} />
        </Animated.View>
      ))}
    </SafeAreaView>
  );
}

/* ----------------------- Styles (Pastel C1) ---------------------- */
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F6F0FB",
    alignItems: "center",
    paddingTop: Platform.OS === "web" ? 26 : 36,
  },
  header: {
    alignItems: "center",
    marginBottom: 6,
  },
  appName: {
    fontSize: 22,
    fontWeight: "800",
    color: "#7B2C6F",
    letterSpacing: 0.6,
  },
  subTitle: {
    color: "#8C5A8C",
    fontSize: 12,
    marginTop: 6,
  },
  targetWrap: {
    marginTop: 6,
    marginBottom: 10,
  },
  targetCard: {
    backgroundColor: "#FFF6FC",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#F0DFF2",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  targetLabel: {
    color: "#AF6C9A",
    fontSize: 12,
    letterSpacing: 1,
  },
  targetNumber: {
    color: "#7B2C6F",
    fontSize: 32,
    fontWeight: "900",
    marginTop: 6,
  },
  gridRowWrap: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  cell: {
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 3,
  },
  cellText: { color: "#5A2350", fontSize: 18, fontWeight: "800" },
  controlsRow: { flexDirection: "row", marginTop: 18, gap: 12, alignItems: "center" },
  primaryBtn: {
    backgroundColor: "#FFB6D5",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    marginRight: 10,
    shadowColor: "#FFB6D5",
    shadowOpacity: 0.18,
    shadowRadius: 14,
  },
  primaryBtnText: { color: "#601A49", fontWeight: "800" },
  ghostBtn: {
    borderWidth: 1,
    borderColor: "#E6C6E5",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "#FFF8FB",
  },
  ghostBtnText: { color: "#7B2C6F", fontWeight: "700" },
  dangerBtn: {
    marginTop: 12,
    backgroundColor: "#FF9FB3",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    shadowColor: "#FF9FB3",
    shadowOpacity: 0.12,
    shadowRadius: 10,
  },
  dangerBtnText: { color: "white", fontWeight: "800" },
  tips: {
    color: "#8C5A8C",
    fontSize: 12,
    marginTop: 14,
    paddingHorizontal: 18,
    textAlign: "center",
  },
});

/* -------------------- Helper functions -------------------- */
function applyGravityAndRefill(grid: CellModel[], size: number) {
  const newGrid = [...grid.map((c) => ({ ...c }))];

  for (let col = 0; col < size; col++) {
    const colVals: (number | null)[] = [];
    for (let row = 0; row < size; row++) {
      const idx = row * size + col;
      colVals.push(newGrid[idx].value);
    }
    const nonNulls = colVals.filter((v) => v != null) as number[];
    const needed = size - nonNulls.length;
    const newTiles = Array.from({ length: needed }).map(() => Math.floor(Math.random() * 9) + 1);
    const finalCol = [...newTiles, ...nonNulls];
    for (let row = 0; row < size; row++) {
      const idx = row * size + col;
      newGrid[idx].value = finalCol[row];
      newGrid[idx].dropping = row < needed;
      newGrid[idx].removing = false;
    }
  }

  return newGrid;
}

function randomTarget(cells: CellModel[], size: number) {
  const available = cells.map((c, i) => ({ v: c.value, i })).filter((x) => x.v != null);
  if (available.length === 0) return 0;
  const attempts = 120;
  for (let a = 0; a < attempts; a++) {
    const len = 2 + (a % 3);
    const start = available[Math.floor(Math.random() * available.length)].i;
    const path = tryMakePathStatic(start, len, size, cells);
    if (path) return sumCells(cells, path);
  }
  const vals = available.map((x) => x.v ?? 0);
  return (vals.reduce((s, v) => s + v, 0) % 20) + 5;
}

function tryMakePathStatic(start: number, length: number, size: number, grid: CellModel[]) {
  const path = [start];
  let current = start;
  for (let i = 1; i < length; i++) {
    const r = Math.floor(current / size);
    const c = current % size;
    const neighbors: number[] = [];
    if (r > 0) neighbors.push((r - 1) * size + c);
    if (r < size - 1) neighbors.push((r + 1) * size + c);
    if (c > 0) neighbors.push(r * size + (c - 1));
    if (c < size - 1) neighbors.push(r * size + (c + 1));
    const valid = neighbors.filter((n) => grid[n].value != null && !path.includes(n));
    if (valid.length === 0) return null;
    const pick = valid[Math.floor(Math.random() * valid.length)];
    path.push(pick);
    current = pick;
  }
  return path;
}
