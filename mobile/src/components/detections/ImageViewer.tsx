import { RotateCw, X } from 'lucide-react-native'
import { useState } from 'react'
import {
  Image,
  type ImageSourcePropType,
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

const MAX_ZOOM = 5

/**
 * A still full screen: pinch to zoom (up to 5×), drag when zoomed, double-tap to zoom in or back.
 * The app is portrait-only, so Landscape turns the image 90° to fill the phone held sideways.
 */
export function ImageViewer({
  source,
  visible,
  onClose,
}: {
  source: ImageSourcePropType
  visible: boolean
  onClose: () => void
}) {
  const screen = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const [landscape, setLandscape] = useState(false)
  const scale = useSharedValue(1)
  const zoom = useSharedValue(1)
  const x = useSharedValue(0)
  const y = useSharedValue(0)
  const from = useSharedValue({ x: 0, y: 0 })

  const zoomTo = (to: number) => {
    'worklet'
    scale.value = withTiming(to)
    zoom.value = to
    if (to === 1) {
      x.value = withTiming(0)
      y.value = withTiming(0)
      from.value = { x: 0, y: 0 }
    }
  }
  // shortcut: zooms about the centre and lets a drag go past the edges; follow the fingers if it feels off.
  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = Math.min(MAX_ZOOM, Math.max(1, zoom.value * e.scale))
    })
    .onEnd(() => zoomTo(scale.value))
  const pan = Gesture.Pan()
    .averageTouches(true)
    .onUpdate((e) => {
      if (zoom.value === 1) return
      x.value = from.value.x + e.translationX
      y.value = from.value.y + e.translationY
    })
    .onEnd(() => {
      from.value = { x: x.value, y: y.value }
    })
  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onStart(() => zoomTo(zoom.value > 1 ? 1 : 2.5))
  const gesture = Gesture.Simultaneous(pinch, pan, doubleTap)

  const moved = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }],
  }))

  const close = () => {
    zoomTo(1)
    setLandscape(false)
    onClose()
  }
  const turn = () => {
    zoomTo(1)
    setLandscape((l) => !l)
  }
  // Turned, the image lies across the screen's height.
  const box = landscape
    ? { width: screen.height, height: screen.width, transform: [{ rotate: '90deg' }] }
    : { width: screen.width, height: screen.height }

  return (
    <Modal visible={visible} onRequestClose={close} animationType="fade" statusBarTranslucent>
      {/* A Modal is its own native root: gestures inside need their own handler root. */}
      <GestureHandlerRootView style={styles.root}>
        <GestureDetector gesture={gesture}>
          <Animated.View style={[styles.fill, moved]}>
            <Image
              source={source}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
              testID="image-viewer"
              style={box}
            />
          </Animated.View>
        </GestureDetector>
        <View style={[styles.bar, { top: insets.top + 8 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={landscape ? 'Portrait' : 'Landscape'}
            onPress={turn}
            hitSlop={8}
            style={styles.button}
          >
            <RotateCw size={22} color="#fff" />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={close}
            hitSlop={8}
            style={styles.button}
          >
            <X size={24} color="#fff" />
          </Pressable>
        </View>
      </GestureHandlerRootView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bar: { position: 'absolute', right: 8, flexDirection: 'row', gap: 8 },
  // Round by nature: a floating icon button over a photo.
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
})
