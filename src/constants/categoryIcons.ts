export interface CategoryIconEntry {
  name: string;
  tags: string;
}

export interface CategoryIconGroup {
  labelKey: string;
  icons: CategoryIconEntry[];
}

export const CATEGORY_ICON_GROUPS: CategoryIconGroup[] = [
  {
    labelKey: 'categories.iconGroupFood',
    icons: [
      { name: 'coffee', tags: 'coffee kopi cafe kafe espresso latte drink minum' },
      { name: 'cup', tags: 'drink minum tea teh boba juice jus cup' },
      { name: 'food-fork-drink', tags: 'food makan meal dining resto restoran' },
      { name: 'noodles', tags: 'noodles mie bakso ramen soto soup food makan' },
      { name: 'pizza', tags: 'pizza fastfood snack jajan food makan' },
      { name: 'cake-variant', tags: 'cake kue dessert bakery roti sweet' },
      { name: 'cart', tags: 'grocery groceries belanja supermarket market cart' },
      { name: 'basket', tags: 'basket pasar grocery belanja vegetables sayur' },
      { name: 'bottle-soda', tags: 'soda bottle drink minum beverage' },
      { name: 'ice-cream', tags: 'ice cream eskrim dessert snack jajan' },
      { name: 'hamburger', tags: 'burger fastfood mcd lunch makan siang' },
    ],
  },
  {
    labelKey: 'categories.iconGroupTransport',
    icons: [
      { name: 'motorbike', tags: 'motorbike motor ojol gojek grab bike ojek' },
      { name: 'car', tags: 'car mobil gocar taxi taksi drive' },
      { name: 'gas-station', tags: 'gas fuel bensin pertamina shell spbu' },
      { name: 'parking', tags: 'parking parkir toll tol' },
      { name: 'bus', tags: 'bus transjakarta public transit' },
      { name: 'train', tags: 'train kereta kai commuter' },
      { name: 'subway-variant', tags: 'subway mrt krl lrt rail' },
      { name: 'airplane', tags: 'airplane flight pesawat travel liburan' },
      { name: 'bed', tags: 'hotel stay penginapan kos sleep travel' },
      { name: 'compass', tags: 'travel trip liburan tour explore' },
      { name: 'map-marker', tags: 'location map jalan outing' },
    ],
  },
  {
    labelKey: 'categories.iconGroupBills',
    icons: [
      { name: 'lightning-bolt', tags: 'electricity listrik pln token bill tagihan' },
      { name: 'water', tags: 'water air pdam bill tagihan' },
      { name: 'wifi', tags: 'wifi internet indihome biznet broadband' },
      { name: 'cellphone', tags: 'phone hp pulsa data paket mobile' },
      { name: 'television', tags: 'tv netflix cable streaming subscription' },
      { name: 'cloud', tags: 'cloud icloud google drive subscription storage' },
      { name: 'home', tags: 'home rumah rent sewa mortgage cicilan' },
      { name: 'wrench', tags: 'repair maintenance servis tukang fix' },
      { name: 'washing-machine', tags: 'laundry cuci pakaian wash' },
      { name: 'fire', tags: 'gas lpg kompor stove utility' },
      { name: 'receipt', tags: 'receipt bill tagihan invoice pajak tax' },
      { name: 'file-document', tags: 'document admin fee biaya dokumen' },
    ],
  },
  {
    labelKey: 'categories.iconGroupShopping',
    icons: [
      { name: 'shopping', tags: 'shopping belanja mall store shop' },
      { name: 'tshirt-crew', tags: 'clothes baju shirt fashion pakaian' },
      { name: 'shoe-sneaker', tags: 'shoes sepatu sneaker fashion' },
      { name: 'gift', tags: 'gift hadiah kado present birthday' },
      { name: 'content-cut', tags: 'haircut salon barbershop potong rambut beauty' },
      { name: 'lipstick', tags: 'beauty makeup skincare kosmetik' },
      { name: 'sunglasses', tags: 'sunglasses kacamata accessories lifestyle' },
      { name: 'watch', tags: 'watch jam tangan gadget accessories' },
      { name: 'sofa', tags: 'furniture sofa dekor rumah decor' },
      { name: 'tag', tags: 'tag promo discount sale shopping' },
      { name: 'monitor', tags: 'tech gadget komputer pc electronics' },
    ],
  },
  {
    labelKey: 'categories.iconGroupHealth',
    icons: [
      { name: 'pill', tags: 'medicine obat apotek vitamin pharmacy' },
      { name: 'medical-bag', tags: 'health kesehatan medical doctor dokter' },
      { name: 'hospital-box', tags: 'hospital rumah sakit klinik rs bpjs' },
      { name: 'dumbbell', tags: 'gym fitness workout olahraga sport' },
      { name: 'run', tags: 'run lari jogging sport olahraga' },
      { name: 'paw', tags: 'pet hewan kucing anjing cat dog' },
      { name: 'baby-carriage', tags: 'baby bayi kids anak family' },
      { name: 'school', tags: 'school sekolah kuliah spp education pendidikan' },
      { name: 'book-open-variant', tags: 'book buku course kursus les belajar' },
      { name: 'music', tags: 'music musik spotify concert konser' },
    ],
  },
  {
    labelKey: 'categories.iconGroupFinance',
    icons: [
      { name: 'cash-multiple', tags: 'salary gaji cash tunai income pemasukan' },
      { name: 'bank', tags: 'bank transfer saving tabungan rekening' },
      { name: 'credit-card', tags: 'card kartu kredit debit cicilan paylater' },
      { name: 'piggy-bank', tags: 'saving tabungan celengan deposit dana darurat' },
      { name: 'chart-line', tags: 'invest investasi saham reksadana profit dividen' },
      { name: 'bitcoin', tags: 'crypto bitcoin kripto web3 invest' },
      { name: 'briefcase', tags: 'work kerja business bisnis proyek freelance' },
      { name: 'laptop', tags: 'freelance laptop remote work side hustle' },
      { name: 'hand-heart', tags: 'charity donation zakat sedekah infaq donasi' },
      { name: 'gamepad-variant', tags: 'game gaming steam hiburan topup' },
      { name: 'movie-open', tags: 'movie film bioskop cinema cgv xxi' },
      { name: 'ticket', tags: 'ticket tiket event konser wisata' },
    ],
  },
];
