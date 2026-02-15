export default {
  headLinkOptions: {
    preset: '2023'
  },
  preset: {
    transparent: {
      // Include a small favicon-sized asset too.
      sizes: [32, 64, 192, 512],
      // The provided logo is wide; add padding so it sits nicely in a square icon.
      padding: 0.2
    },
    maskable: {
      sizes: [512]
    },
    apple: {
      sizes: [180]
    }
  },
  // Source icon: user-provided Crossroads Solar logo (copied into public/)
  images: ['public/icon-source.png']
}
