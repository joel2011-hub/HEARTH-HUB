import type { CatalogProduct, ShoppingPlace } from '../types/homebase';

interface SeedProductSpec {
  id: string;
  name: string;
  category: string;
  places: ShoppingPlace[];
  unit: string;
  brand?: string;
  alt?: string[];
  price?: number;
}

const p = (
  id: string,
  name: string,
  category: string,
  places: ShoppingPlace[],
  unit: string,
  opts?: { brand?: string; alt?: string[]; price?: number }
): SeedProductSpec => ({
  id,
  name,
  category,
  places,
  unit,
  brand: opts?.brand,
  alt: opts?.alt,
  price: opts?.price,
});

const SEED_SPECS: SeedProductSpec[] = [
  // =========================================================================
  // PART 2A & 3A — GRAINS, RICE, PASTA, BEANS, FLOUR & STAPLES
  // =========================================================================
  p('cat-local-rice', 'Local rice', 'Rice and Pasta', ['MARKET'], 'kg', {
    alt: ['Nigerian local rice', 'Abakaliki rice', 'Igbimo rice'],
    price: 2200,
  }),
  p('cat-foreign-rice', 'Foreign rice', 'Rice and Pasta', ['MARKET'], 'bags', {
    alt: ['Parboiled rice', 'Imported rice'],
    price: 82000,
  }),
  p('cat-ofada-rice', 'Ofada rice', 'Rice and Pasta', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Unpolished Ofada', 'Brown Ofada rice'],
    price: 3200,
  }),
  p('cat-brown-rice', 'Brown rice', 'Rice and Pasta', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Whole grain brown rice'],
    price: 3000,
  }),
  p('cat-white-rice', 'White rice', 'Rice and Pasta', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Long grain white rice'],
    price: 2400,
  }),
  p('cat-golden-penny-rice', 'Golden Penny rice', 'Rice and Pasta', ['SUPERMARKET'], 'bags', {
    brand: 'Golden Penny',
    alt: ['GP Rice', 'Golden Penny Long Grain'],
    price: 8500,
  }),
  p('cat-mama-gold-rice', 'Mama Gold rice', 'Rice and Pasta', ['SUPERMARKET'], 'bags', {
    brand: 'Mama Gold',
    alt: ['Mama Gold Parboiled Rice'],
    price: 8600,
  }),
  p('cat-royal-stallion-rice', 'Royal Stallion rice', 'Rice and Pasta', ['SUPERMARKET'], 'bags', {
    brand: 'Royal Stallion',
    alt: ['Stallion rice', 'Royal Stallion Basmati'],
    price: 18500,
  }),
  p('cat-caprice-rice', 'Caprice rice', 'Rice and Pasta', ['SUPERMARKET'], 'bags', {
    brand: 'Caprice',
    alt: ['Caprice Parboiled Rice'],
    price: 9200,
  }),
  p('cat-indomie-noodles', 'Indomie noodles', 'Rice and Pasta', ['SUPERMARKET'], 'cartons', {
    brand: 'Indomie',
    alt: ['Indomie Instant Noodles', 'Indomitables', 'Super Pack'],
    price: 9800,
  }),
  p('cat-golden-penny-noodles', 'Golden Penny noodles', 'Rice and Pasta', ['SUPERMARKET'], 'cartons', {
    brand: 'Golden Penny',
    alt: ['GP Noodles'],
    price: 9200,
  }),
  p('cat-spaghetti', 'Spaghetti', 'Rice and Pasta', ['SUPERMARKET'], 'packs', {
    brand: 'Golden Penny',
    alt: ['Spag', 'Golden Penny Spaghetti', 'Dangote Spaghetti'],
    price: 1100,
  }),
  p('cat-macaroni', 'Macaroni', 'Rice and Pasta', ['SUPERMARKET'], 'packs', {
    brand: 'Golden Penny',
    alt: ['Elbow macaroni', 'Macaroni pasta'],
    price: 1100,
  }),
  p('cat-pasta', 'Pasta', 'Rice and Pasta', ['SUPERMARKET'], 'packs', {
    alt: ['Penne', 'Fusilli', 'Twists pasta'],
    price: 1400,
  }),
  p('cat-couscous', 'Couscous', 'Rice and Pasta', ['SUPERMARKET'], 'packs', {
    alt: ['Moroccan couscous', 'Golden Penny Couscous'],
    price: 2200,
  }),

  // Beans and Legumes
  p('cat-brown-beans', 'Brown beans', 'Beans and Legumes', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Drum beans', 'Ewa pupa'],
    price: 2600,
  }),
  p('cat-white-beans', 'White beans', 'Beans and Legumes', ['MARKET'], 'kg', {
    alt: ['Ewa funfun'],
    price: 2400,
  }),
  p('cat-black-eyed-beans', 'Black-eyed beans', 'Beans and Legumes', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Black eyed peas', 'Akara beans'],
    price: 2500,
  }),
  p('cat-honey-beans', 'Honey beans (Oloyin)', 'Beans and Legumes', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Oloyin beans', 'Ewa oloyin', 'Sweet brown beans'],
    price: 2900,
  }),
  p('cat-bambara-nuts', 'Bambara nuts', 'Beans and Legumes', ['MARKET'], 'kg', {
    alt: ['Okpa flour beans', 'Okpa', 'Epa-roro'],
    price: 2600,
  }),

  // Grains and Staples (Market + Supermarket shared)
  p('cat-garri-white', 'Garri (white)', 'Grains and Staples', ['MARKET'], 'kg', {
    alt: ['White garri', 'Ijebu garri', 'Cassava flakes'],
    price: 1200,
  }),
  p('cat-garri-yellow', 'Garri (yellow)', 'Grains and Staples', ['MARKET'], 'kg', {
    alt: ['Yellow garri', 'Red oil garri', 'Bendel garri'],
    price: 1300,
  }),
  p('cat-semolina', 'Semolina', 'Grains and Staples', ['MARKET', 'SUPERMARKET'], 'bags', {
    brand: 'Golden Penny',
    alt: ['Semovita', 'Golden Penny Semovita', 'Semo'],
    price: 3800,
  }),
  p('cat-millet', 'Millet', 'Grains and Staples', ['MARKET'], 'kg', {
    alt: ['Jero', 'Pearl millet'],
    price: 1500,
  }),
  p('cat-guinea-corn', 'Guinea corn', 'Grains and Staples', ['MARKET'], 'kg', {
    alt: ['Sorghum', 'Dawa', 'Oka baba'],
    price: 1500,
  }),
  p('cat-maize', 'Maize', 'Grains and Staples', ['MARKET'], 'kg', {
    alt: ['Dried maize', 'Agbado', 'Ogi maize'],
    price: 1400,
  }),
  p('cat-corn', 'Corn', 'Grains and Staples', ['MARKET'], 'pieces', {
    alt: ['Fresh corn', 'Sweet corn cob'],
    price: 300,
  }),
  p('cat-groundnut', 'Groundnut', 'Grains and Staples', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Peanuts', 'Raw groundnuts', 'Roasted peanuts', 'Epa'],
    price: 2800,
  }),
  p('cat-acha-fonio', 'Acha (Fonio)', 'Grains and Staples', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Acha', 'Fonio', 'Hungry rice'],
    price: 3500,
  }),
  p('cat-sugar', 'Sugar', 'Grains and Staples', ['MARKET', 'SUPERMARKET'], 'packs', {
    brand: 'Dangote',
    alt: ['Granulated sugar', 'Cube sugar', 'St Louis sugar'],
    price: 1400,
  }),
  p('cat-brown-sugar', 'Brown sugar', 'Grains and Staples', ['SUPERMARKET'], 'packs', {
    alt: ['Soft brown sugar', 'Demerara sugar'],
    price: 2400,
  }),
  p('cat-white-sugar', 'White sugar', 'Grains and Staples', ['MARKET', 'SUPERMARKET'], 'packs', {
    brand: 'Dangote',
    alt: ['Refined white sugar'],
    price: 1450,
  }),

  // Flour and Baking Ingredients
  p('cat-wheat-flour', 'Wheat flour', 'Flour and Baking Ingredients', ['MARKET', 'SUPERMARKET'], 'bags', {
    alt: ['Whole wheat flour', 'Honeywell wheat meal'],
    price: 3200,
  }),
  p('cat-cassava-flour', 'Cassava flour', 'Flour and Baking Ingredients', ['MARKET'], 'kg', {
    alt: ['Lafun', 'Fufu flour'],
    price: 1600,
  }),
  p('cat-yam-flour', 'Yam flour (Amala)', 'Flour and Baking Ingredients', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Elubo', 'Amala flour', 'Elubo isu'],
    price: 2800,
  }),
  p('cat-plantain-flour', 'Plantain flour', 'Flour and Baking Ingredients', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Elubo ogede', 'Unripe plantain flour'],
    price: 3500,
  }),
  p('cat-maize-flour', 'Maize flour', 'Flour and Baking Ingredients', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Tuwo masara flour', 'Pap flour'],
    price: 1700,
  }),
  p('cat-groundnut-flour', 'Groundnut flour', 'Flour and Baking Ingredients', ['MARKET'], 'kg', {
    alt: ['Kuli flour', 'Defatted peanut flour'],
    price: 2600,
  }),
  p('cat-plain-flour', 'Plain flour', 'Flour and Baking Ingredients', ['SUPERMARKET'], 'packs', {
    brand: 'Golden Penny',
    alt: ['All-purpose flour', 'Baking flour'],
    price: 2100,
  }),
  p('cat-self-raising-flour', 'Self-raising flour', 'Flour and Baking Ingredients', ['SUPERMARKET'], 'packs', {
    alt: ['Self rising flour'],
    price: 2600,
  }),
  p('cat-corn-flour', 'Corn flour', 'Flour and Baking Ingredients', ['SUPERMARKET'], 'packs', {
    alt: ['Fine cornmeal', 'Polenta'],
    price: 1800,
  }),
  p('cat-cornstarch', 'Cornstarch', 'Flour and Baking Ingredients', ['SUPERMARKET'], 'packs', {
    alt: ['Corn starch', 'Thickener'],
    price: 1900,
  }),
  p('cat-breadcrumbs', 'Breadcrumbs', 'Flour and Baking Ingredients', ['SUPERMARKET'], 'packs', {
    alt: ['Panko breadcrumbs', 'Coating crumbs'],
    price: 2200,
  }),
  p('cat-pancake-mix', 'Pancake mix', 'Flour and Baking Ingredients', ['SUPERMARKET'], 'packs', {
    alt: ['Waffle & pancake mix'],
    price: 2900,
  }),
  p('cat-cake-mix', 'Cake mix', 'Flour and Baking Ingredients', ['SUPERMARKET'], 'packs', {
    alt: ['Vanilla cake mix', 'Chocolate cake mix'],
    price: 3400,
  }),
  p('cat-baking-powder', 'Baking powder', 'Flour and Baking Ingredients', ['SUPERMARKET'], 'tins', {
    alt: ['Royal baking powder'],
    price: 1200,
  }),
  p('cat-baking-soda', 'Baking soda', 'Flour and Baking Ingredients', ['SUPERMARKET'], 'packs', {
    alt: ['Bicarbonate of soda'],
    price: 1100,
  }),
  p('cat-vanilla-essence', 'Vanilla essence', 'Flour and Baking Ingredients', ['SUPERMARKET'], 'bottles', {
    alt: ['Vanilla flavouring', 'Vanilla extract'],
    price: 1500,
  }),
  p('cat-food-colouring', 'Food colouring', 'Flour and Baking Ingredients', ['SUPERMARKET'], 'bottles', {
    alt: ['Liquid food colour'],
    price: 1200,
  }),

  // =========================================================================
  // PART 2B — TUBERS AND ROOTS
  // =========================================================================
  p('cat-yam', 'Yam', 'Tubers and Roots', ['MARKET'], 'pieces', {
    alt: ['Puna yam', 'White yam', 'Isu'],
    price: 4500,
  }),
  p('cat-water-yam', 'Water yam', 'Tubers and Roots', ['MARKET'], 'pieces', {
    alt: ['Ewura', 'Ojojo yam'],
    price: 3500,
  }),
  p('cat-sweet-potatoes', 'Sweet potatoes', 'Tubers and Roots', ['MARKET'], 'kg', {
    alt: ['Orange sweet potato', 'Anamo'],
    price: 1500,
  }),
  p('cat-irish-potatoes', 'Irish potatoes', 'Tubers and Roots', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Jos potatoes', 'White potatoes'],
    price: 2200,
  }),
  p('cat-cassava', 'Cassava', 'Tubers and Roots', ['MARKET'], 'kg', {
    alt: ['Raw cassava', 'Ege'],
    price: 1100,
  }),
  p('cat-cocoyam', 'Cocoyam', 'Tubers and Roots', ['MARKET'], 'kg', {
    alt: ['Ede', 'Koko'],
    price: 1800,
  }),
  p('cat-taro', 'Taro', 'Tubers and Roots', ['MARKET'], 'kg', {
    alt: ['Taro root'],
    price: 1900,
  }),
  p('cat-fresh-ginger', 'Fresh ginger', 'Tubers and Roots', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Ginger root', 'Ata ile'],
    price: 2500,
  }),
  p('cat-fresh-turmeric', 'Fresh turmeric', 'Tubers and Roots', ['MARKET'], 'kg', {
    alt: ['Turmeric root', 'Ata ile pupa'],
    price: 2400,
  }),

  // =========================================================================
  // PART 2C — VEGETABLES
  // =========================================================================
  p('cat-fresh-tomatoes', 'Fresh tomatoes', 'Vegetables', ['MARKET'], 'kg', {
    alt: ['Tomatoes', 'Roma tomatoes', 'Jos tomatoes', 'Danba'],
    price: 3000,
  }),
  p('cat-plum-tomatoes', 'Plum tomatoes', 'Vegetables', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Plum tomato'],
    price: 3200,
  }),
  p('cat-cherry-tomatoes', 'Cherry tomatoes', 'Vegetables', ['SUPERMARKET', 'MARKET'], 'packs', {
    alt: ['Salad cherry tomatoes'],
    price: 2500,
  }),
  p('cat-onions', 'Onions', 'Vegetables', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Alubosa', 'Cooking onions'],
    price: 2200,
  }),
  p('cat-red-onions', 'Red onions', 'Vegetables', ['MARKET'], 'kg', {
    alt: ['Purple onions', 'Kano red onions'],
    price: 2300,
  }),
  p('cat-white-onions', 'White onions', 'Vegetables', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Sweet white onions'],
    price: 2600,
  }),
  p('cat-spring-onions', 'Spring onions', 'Vegetables', ['MARKET', 'SUPERMARKET'], 'bunches', {
    alt: ['Green onions', 'Scallions'],
    price: 700,
  }),
  p('cat-pepper', 'Pepper', 'Vegetables', ['MARKET'], 'kg', {
    alt: ['Fresh pepper', 'Ata'],
    price: 2800,
  }),
  p('cat-scotch-bonnet', 'Scotch bonnet pepper (Atarodo)', 'Vegetables', ['MARKET'], 'kg', {
    alt: ['Atarodo', 'Rodo', 'Habanero'],
    price: 3500,
  }),
  p('cat-bell-pepper-tatashe', 'Bell pepper (Tatashe)', 'Vegetables', ['MARKET'], 'kg', {
    alt: ['Tatashe', 'Red tatashe', 'Sombo'],
    price: 3200,
  }),
  p('cat-green-pepper', 'Green pepper', 'Vegetables', ['MARKET', 'SUPERMARKET'], 'pieces', {
    alt: ['Green bell pepper'],
    price: 600,
  }),
  p('cat-red-pepper', 'Red pepper', 'Vegetables', ['MARKET', 'SUPERMARKET'], 'pieces', {
    alt: ['Red bell pepper'],
    price: 800,
  }),
  p('cat-yellow-pepper', 'Yellow pepper', 'Vegetables', ['MARKET', 'SUPERMARKET'], 'pieces', {
    alt: ['Yellow bell pepper'],
    price: 800,
  }),
  p('cat-okra', 'Okra', 'Vegetables', ['MARKET'], 'kg', {
    alt: ['Ila', 'Okro'],
    price: 1800,
  }),
  p('cat-bitter-leaf', 'Bitter leaf', 'Vegetables', ['MARKET'], 'bunches', {
    alt: ['Onugbu', 'Ewuro'],
    price: 600,
  }),
  p('cat-pumpkin-leaves', 'Pumpkin leaves (Ugu)', 'Vegetables', ['MARKET'], 'bunches', {
    alt: ['Ugu', 'Ugwu', 'Fluted pumpkin leaf'],
    price: 800,
  }),
  p('cat-spinach', 'Spinach', 'Vegetables', ['MARKET', 'SUPERMARKET'], 'bunches', {
    alt: ['Efo tete', 'Green', 'Amaranth'],
    price: 700,
  }),
  p('cat-waterleaf', 'Waterleaf', 'Vegetables', ['MARKET'], 'bunches', {
    alt: ['Gbure', 'Water leaf'],
    price: 600,
  }),
  p('cat-scent-leaf', 'Scent leaf', 'Vegetables', ['MARKET'], 'bunches', {
    alt: ['Efirin', 'Nchuanwu', 'Basil leaf'],
    price: 500,
  }),
  p('cat-ewedu', 'Ewedu', 'Vegetables', ['MARKET'], 'bunches', {
    alt: ['Jute leaves', 'Ayoyo'],
    price: 500,
  }),
  p('cat-oha-leaves', 'Oha leaves', 'Vegetables', ['MARKET'], 'bunches', {
    alt: ['Ora leaves', 'Oha soup leaf'],
    price: 700,
  }),
  p('cat-uziza-leaves', 'Uziza leaves', 'Vegetables', ['MARKET'], 'bunches', {
    alt: ['Uziza', 'Iyere leaf'],
    price: 600,
  }),
  p('cat-cucumber', 'Cucumber', 'Vegetables', ['MARKET', 'SUPERMARKET'], 'pieces', {
    alt: ['Fresh cucumber'],
    price: 600,
  }),
  p('cat-carrots', 'Carrots', 'Vegetables', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Fresh carrots'],
    price: 2000,
  }),
  p('cat-cabbage', 'Cabbage', 'Vegetables', ['MARKET', 'SUPERMARKET'], 'pieces', {
    alt: ['Green cabbage'],
    price: 1500,
  }),
  p('cat-lettuce', 'Lettuce', 'Vegetables', ['MARKET', 'SUPERMARKET'], 'pieces', {
    alt: ['Iceberg lettuce', 'Romaine lettuce'],
    price: 1200,
  }),
  p('cat-garden-eggs', 'Garden eggs', 'Vegetables', ['MARKET'], 'kg', {
    alt: ['Igba', 'Anara', 'African eggplant'],
    price: 1500,
  }),
  p('cat-fresh-garlic', 'Fresh garlic', 'Vegetables', ['MARKET', 'SUPERMARKET'], 'packs', {
    alt: ['Garlic bulbs', 'Ayu'],
    price: 1200,
  }),

  // =========================================================================
  // PART 2D — FRUITS
  // =========================================================================
  p('cat-oranges', 'Oranges', 'Fruits', ['MARKET', 'SUPERMARKET'], 'dozens', {
    alt: ['Sweet oranges', 'Osan'],
    price: 1800,
  }),
  p('cat-bananas', 'Bananas', 'Fruits', ['MARKET', 'SUPERMARKET'], 'bunches', {
    alt: ['Ogede paranta', 'Sweet bananas'],
    price: 1500,
  }),
  p('cat-plantain', 'Plantain', 'Fruits', ['MARKET'], 'bunches', {
    alt: ['Ogede agbagba', 'Ripe plantain', 'Unripe plantain', 'Dodo'],
    price: 3500,
  }),
  p('cat-apples', 'Apples', 'Fruits', ['MARKET', 'SUPERMARKET'], 'pieces', {
    alt: ['Red apples', 'Green apples'],
    price: 700,
  }),
  p('cat-watermelon', 'Watermelon', 'Fruits', ['MARKET', 'SUPERMARKET'], 'pieces', {
    alt: ['Fresh watermelon'],
    price: 2500,
  }),
  p('cat-pineapple', 'Pineapple', 'Fruits', ['MARKET', 'SUPERMARKET'], 'pieces', {
    alt: ['Ope oyinbo'],
    price: 1800,
  }),
  p('cat-pawpaw', 'Pawpaw', 'Fruits', ['MARKET'], 'pieces', {
    alt: ['Papaya', 'Ibepe'],
    price: 1500,
  }),
  p('cat-mangoes', 'Mangoes', 'Fruits', ['MARKET'], 'dozens', {
    alt: ['Mangoro', 'Julie mango'],
    price: 2000,
  }),
  p('cat-avocado', 'Avocado', 'Fruits', ['MARKET', 'SUPERMARKET'], 'pieces', {
    alt: ['Pear avocado', 'Ube oyibo'],
    price: 800,
  }),
  p('cat-coconut', 'Coconut', 'Fruits', ['MARKET'], 'pieces', {
    alt: ['Agbon', 'Fresh coconut'],
    price: 700,
  }),
  p('cat-grapes', 'Grapes', 'Fruits', ['MARKET', 'SUPERMARKET'], 'packs', {
    alt: ['Seedless grapes', 'Red grapes'],
    price: 4500,
  }),
  p('cat-guava', 'Guava', 'Fruits', ['MARKET'], 'kg', {
    alt: ['Fresh guava'],
    price: 1600,
  }),
  p('cat-tangerines', 'Tangerines', 'Fruits', ['MARKET'], 'dozens', {
    alt: ['Tangelo', 'Mandarin'],
    price: 1800,
  }),
  p('cat-lemons', 'Lemons', 'Fruits', ['MARKET', 'SUPERMARKET'], 'pieces', {
    alt: ['Yellow lemon'],
    price: 500,
  }),
  p('cat-limes', 'Limes', 'Fruits', ['MARKET'], 'dozens', {
    alt: ['Osan wewe', 'Green lime'],
    price: 900,
  }),
  p('cat-agbalumo', 'African star apple (Agbalumo)', 'Fruits', ['MARKET'], 'dozens', {
    alt: ['Agbalumo', 'Udara', 'Cherry apple'],
    price: 1200,
  }),
  p('cat-pears', 'Pears', 'Fruits', ['MARKET', 'SUPERMARKET'], 'pieces', {
    alt: ['Ube', 'African pear', 'Green pear'],
    price: 700,
  }),
  p('cat-strawberries', 'Strawberries', 'Fruits', ['MARKET', 'SUPERMARKET'], 'packs', {
    alt: ['Fresh strawberries'],
    price: 5500,
  }),

  // =========================================================================
  // PART 2E & 3B — COOKING OILS, CONDIMENTS, SPICES & ESSENTIALS
  // =========================================================================
  p('cat-palm-oil', 'Palm oil', 'Cooking Oils', ['MARKET', 'SUPERMARKET'], 'L', {
    alt: ['Red oil', 'Epo pupa'],
    price: 3800,
  }),
  p('cat-groundnut-oil', 'Groundnut oil', 'Cooking Oils', ['MARKET', 'SUPERMARKET'], 'L', {
    alt: ['Peanut oil', 'Ororo'],
    price: 4200,
  }),
  p('cat-local-cooking-oil', 'Locally produced cooking oil', 'Cooking Oils', ['MARKET'], 'L', {
    alt: ['Local vegetable oil', 'Palm kernel oil'],
    price: 3400,
  }),
  p('cat-coconut-oil', 'Coconut oil', 'Cooking Oils', ['MARKET', 'SUPERMARKET'], 'bottles', {
    alt: ['Virgin coconut oil'],
    price: 3500,
  }),
  p('cat-vegetable-oil', 'Vegetable oil', 'Cooking Oils', ['SUPERMARKET'], 'L', {
    brand: "Devon King's",
    alt: ["Devon King's Oil", 'Power Oil', 'Mamador Oil', 'Golden Terra Oil'],
    price: 4500,
  }),
  p('cat-sunflower-oil', 'Sunflower oil', 'Cooking Oils', ['SUPERMARKET'], 'L', {
    alt: ['Golden Sunflower Oil'],
    price: 5200,
  }),
  p('cat-olive-oil', 'Olive oil', 'Cooking Oils', ['SUPERMARKET'], 'bottles', {
    alt: ['Extra virgin olive oil', 'Goya olive oil'],
    price: 8500,
  }),
  p('cat-cooking-spray', 'Cooking spray', 'Cooking Oils', ['SUPERMARKET'], 'bottles', {
    alt: ['Non-stick spray'],
    price: 4800,
  }),

  // Spices, Seasonings & Traditional Cooking Ingredients
  p('cat-crayfish', 'Crayfish', 'Spices and Seasonings', ['MARKET'], 'kg', {
    alt: ['Ground crayfish', 'Ede', 'Oron crayfish'],
    price: 6500,
  }),
  p('cat-dried-prawns', 'Dried prawns', 'Spices and Seasonings', ['MARKET'], 'kg', {
    alt: ['Smoked prawns'],
    price: 7500,
  }),
  p('cat-dried-pepper', 'Dried pepper', 'Spices and Seasonings', ['MARKET'], 'kg', {
    alt: ['Ata gbigbe', 'Cameroon pepper'],
    price: 4000,
  }),
  p('cat-ground-pepper', 'Ground pepper', 'Spices and Seasonings', ['MARKET'], 'packs', {
    alt: ['Chili powder', 'Cayenne pepper'],
    price: 1800,
  }),
  p('cat-egusi', 'Egusi', 'Spices and Seasonings', ['MARKET'], 'kg', {
    alt: ['Melon seeds', 'Ground egusi'],
    price: 4200,
  }),
  p('cat-ogbono', 'Ogbono', 'Spices and Seasonings', ['MARKET'], 'kg', {
    alt: ['Wild mango seeds', 'Apon'],
    price: 6800,
  }),
  p('cat-locust-beans', 'Locust beans (Iru)', 'Spices and Seasonings', ['MARKET'], 'packs', {
    alt: ['Iru', 'Iru woro', 'Iru pete'],
    price: 800,
  }),
  p('cat-ogiri', 'Ogiri', 'Spices and Seasonings', ['MARKET'], 'packs', {
    alt: ['Ogiri Igbo', 'Ogiri okpei'],
    price: 600,
  }),
  p('cat-dawadawa', 'Dawadawa', 'Spices and Seasonings', ['MARKET'], 'packs', {
    alt: ['Daddawa'],
    price: 700,
  }),
  p('cat-potash', 'Potash', 'Spices and Seasonings', ['MARKET'], 'packs', {
    alt: ['Kaun', 'Akanwu', 'Edible potash'],
    price: 400,
  }),
  p('cat-dried-spices', 'Dried spices', 'Spices and Seasonings', ['MARKET'], 'packs', {
    alt: ['Pepper soup spice', 'Suya spice', 'Yaji', 'Ehuru', 'Uda'],
    price: 1200,
  }),
  p('cat-local-seasoning', 'Local seasoning ingredients', 'Spices and Seasonings', ['MARKET'], 'packs', {
    alt: ['Uyayak', 'Uziza seeds', 'Alligator pepper'],
    price: 1000,
  }),
  p('cat-local-herbs', 'Local cooking herbs', 'Spices and Seasonings', ['MARKET'], 'bunches', {
    alt: ['Dry scent leaf', 'Bay leaf'],
    price: 700,
  }),
  p('cat-salt', 'Salt', 'Spices and Seasonings', ['MARKET', 'SUPERMARKET'], 'packs', {
    brand: 'Dangote',
    alt: ['Cooking salt', 'Table salt'],
    price: 600,
  }),
  p('cat-iodised-salt', 'Iodised salt', 'Spices and Seasonings', ['SUPERMARKET'], 'packs', {
    brand: 'Mr Chef',
    alt: ['Dangote Iodised Salt'],
    price: 750,
  }),
  p('cat-seasoning-cubes', 'Seasoning cubes', 'Spices and Seasonings', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'Maggi',
    alt: ['Maggi Star', 'Knorr cubes', 'Royco', 'Terra cubes'],
    price: 1500,
  }),
  p('cat-curry-powder', 'Curry powder', 'Spices and Seasonings', ['SUPERMARKET'], 'sachets', {
    brand: 'Ducros',
    alt: ['Ducros curry', 'Lion curry', 'Larsor curry'],
    price: 700,
  }),
  p('cat-thyme', 'Thyme', 'Spices and Seasonings', ['SUPERMARKET'], 'sachets', {
    brand: 'Ducros',
    alt: ['Ducros thyme', 'Dried thyme'],
    price: 700,
  }),
  p('cat-black-pepper', 'Black pepper', 'Spices and Seasonings', ['SUPERMARKET'], 'bottles', {
    alt: ['Ground black pepper', 'Peppercorns'],
    price: 1900,
  }),
  p('cat-mixed-spices', 'Mixed spices', 'Spices and Seasonings', ['SUPERMARKET'], 'bottles', {
    alt: ['All-purpose seasoning', 'Italian seasoning'],
    price: 2100,
  }),
  p('cat-paprika', 'Paprika', 'Spices and Seasonings', ['SUPERMARKET'], 'bottles', {
    alt: ['Smoked paprika', 'Sweet paprika'],
    price: 2100,
  }),
  p('cat-ground-cinnamon', 'Ground cinnamon', 'Spices and Seasonings', ['SUPERMARKET'], 'bottles', {
    alt: ['Cinnamon powder'],
    price: 2200,
  }),
  p('cat-honey', 'Honey', 'Breakfast Beverages', ['MARKET', 'SUPERMARKET'], 'bottles', {
    alt: ['Pure natural honey', 'Wildflower honey'],
    price: 4500,
  }),

  // =========================================================================
  // PART 3C — DAIRY AND REFRIGERATED PRODUCTS
  // =========================================================================
  p('cat-peak-milk', 'Peak milk', 'Dairy and Eggs', ['SUPERMARKET'], 'tins', {
    brand: 'Peak',
    alt: ['Peak Evaporated Milk', 'Peak Full Cream Powder'],
    price: 900,
  }),
  p('cat-three-crowns-milk', 'Three Crowns milk', 'Dairy and Eggs', ['SUPERMARKET'], 'tins', {
    brand: 'Three Crowns',
    alt: ['3 Crowns Milk', 'Three Crowns Evaporated'],
    price: 850,
  }),
  p('cat-cowbell-milk', 'Cowbell milk', 'Dairy and Eggs', ['SUPERMARKET'], 'packs', {
    brand: 'Cowbell',
    alt: ['Cowbell Powdered Milk', 'Cowbell Sachet'],
    price: 2200,
  }),
  p('cat-dano-milk', 'Dano milk', 'Dairy and Eggs', ['SUPERMARKET'], 'packs', {
    brand: 'Dano',
    alt: ['Dano Full Cream', 'Dano Cool Cow'],
    price: 2800,
  }),
  p('cat-loya-milk', 'Loya milk', 'Dairy and Eggs', ['SUPERMARKET'], 'packs', {
    brand: 'Loya',
    alt: ['Loya Full Cream Milk'],
    price: 2900,
  }),
  p('cat-hollandia-milk', 'Hollandia milk', 'Dairy and Eggs', ['SUPERMARKET'], 'packs', {
    brand: 'Hollandia',
    alt: ['Hollandia Evap', 'Hollandia Full Cream'],
    price: 1600,
  }),
  p('cat-evaporated-milk', 'Evaporated milk', 'Dairy and Eggs', ['SUPERMARKET'], 'tins', {
    alt: ['Liquid tin milk'],
    price: 850,
  }),
  p('cat-powdered-milk', 'Powdered milk', 'Dairy and Eggs', ['SUPERMARKET'], 'tins', {
    alt: ['Full cream milk powder', 'Instant milk powder'],
    price: 5800,
  }),
  p('cat-condensed-milk', 'Condensed milk', 'Dairy and Eggs', ['SUPERMARKET'], 'tins', {
    alt: ['Sweetened condensed milk'],
    price: 1800,
  }),
  p('cat-yoghurt', 'Yoghurt', 'Dairy and Eggs', ['SUPERMARKET'], 'bottles', {
    brand: 'Hollandia',
    alt: ['Hollandia Yoghurt', 'FanYogo'],
    price: 1800,
  }),
  p('cat-drinking-yoghurt', 'Drinking yoghurt', 'Dairy and Eggs', ['SUPERMARKET'], 'bottles', {
    brand: 'Hollandia',
    alt: ['Sweetened drinking yoghurt'],
    price: 1700,
  }),
  p('cat-greek-yoghurt', 'Greek yoghurt', 'Dairy and Eggs', ['SUPERMARKET'], 'bottles', {
    alt: ['Thick Greek yoghurt'],
    price: 3800,
  }),
  p('cat-plain-yoghurt', 'Plain yoghurt', 'Dairy and Eggs', ['SUPERMARKET'], 'bottles', {
    alt: ['Unsweetened plain yoghurt'],
    price: 2500,
  }),
  p('cat-flavoured-yoghurt', 'Flavoured yoghurt', 'Dairy and Eggs', ['SUPERMARKET'], 'bottles', {
    alt: ['Strawberry yoghurt', 'Vanilla yoghurt'],
    price: 1900,
  }),
  p('cat-cheese', 'Cheese', 'Dairy and Eggs', ['SUPERMARKET'], 'packs', {
    alt: ['Sliced cheese', 'Dairy cheese'],
    price: 4200,
  }),
  p('cat-cheddar-cheese', 'Cheddar cheese', 'Dairy and Eggs', ['SUPERMARKET'], 'packs', {
    alt: ['Cheddar block', 'Grated cheddar'],
    price: 4800,
  }),
  p('cat-mozzarella', 'Mozzarella', 'Dairy and Eggs', ['SUPERMARKET'], 'packs', {
    alt: ['Mozzarella pizza cheese'],
    price: 5200,
  }),
  p('cat-butter', 'Butter', 'Dairy and Eggs', ['SUPERMARKET'], 'packs', {
    alt: ['Salted butter', 'Unsalted butter', 'Kerrygold'],
    price: 3800,
  }),
  p('cat-margarine', 'Margarine', 'Dairy and Eggs', ['SUPERMARKET'], 'packs', {
    brand: 'Blue Band',
    alt: ['Blue Band', 'Bama margarine'],
    price: 2200,
  }),
  p('cat-cream', 'Cream', 'Dairy and Eggs', ['SUPERMARKET'], 'packs', {
    alt: ['Whipping cream', 'Cooking cream', 'Heavy cream'],
    price: 3600,
  }),
  p('cat-eggs', 'Fresh eggs', 'Dairy and Eggs', ['MARKET', 'SUPERMARKET'], 'crates', {
    alt: ['Crate of eggs', 'Chicken eggs'],
    price: 5800,
  }),

  // =========================================================================
  // PART 3D — CANNED AND PACKAGED FOODS & CONDIMENTS
  // =========================================================================
  p('cat-mayonnaise', 'Mayonnaise', 'Canned and Packaged Foods', ['SUPERMARKET'], 'bottles', {
    brand: 'Bama',
    alt: ['Bama mayonnaise', 'Heinz mayo'],
    price: 3200,
  }),
  p('cat-ketchup', 'Ketchup', 'Canned and Packaged Foods', ['SUPERMARKET'], 'bottles', {
    brand: 'Heinz',
    alt: ['Tomato ketchup'],
    price: 2800,
  }),
  p('cat-tomato-paste', 'Tomato paste', 'Canned and Packaged Foods', ['SUPERMARKET'], 'tins', {
    brand: 'Gino',
    alt: ['Gino tomato paste', 'Tasty Tom', 'Derica'],
    price: 1200,
  }),
  p('cat-tomato-puree', 'Tomato purée', 'Canned and Packaged Foods', ['SUPERMARKET'], 'tins', {
    alt: ['Tomato puree'],
    price: 1600,
  }),
  p('cat-tomato-paste-sachets', 'Tomato paste sachets', 'Canned and Packaged Foods', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'Gino',
    alt: ['Sachet tomato', 'Gino sachet', 'Tasty Tom sachet'],
    price: 1500,
  }),
  p('cat-salad-cream', 'Salad cream', 'Canned and Packaged Foods', ['SUPERMARKET'], 'bottles', {
    brand: 'Heinz',
    alt: ['Heinz salad cream'],
    price: 2900,
  }),
  p('cat-soy-sauce', 'Soy sauce', 'Canned and Packaged Foods', ['SUPERMARKET'], 'bottles', {
    alt: ['Dark soy sauce', 'Light soy sauce'],
    price: 2400,
  }),
  p('cat-vinegar', 'Vinegar', 'Canned and Packaged Foods', ['SUPERMARKET'], 'bottles', {
    alt: ['White vinegar', 'Apple cider vinegar'],
    price: 1800,
  }),
  p('cat-mustard', 'Mustard', 'Canned and Packaged Foods', ['SUPERMARKET'], 'bottles', {
    alt: ['Yellow mustard', 'Dijon mustard'],
    price: 2600,
  }),
  p('cat-canned-tomatoes', 'Canned tomatoes', 'Canned and Packaged Foods', ['SUPERMARKET'], 'tins', {
    alt: ['Plum peeled tomatoes', 'Chopped canned tomatoes'],
    price: 1800,
  }),
  p('cat-canned-sweet-corn', 'Canned sweet corn', 'Canned and Packaged Foods', ['SUPERMARKET'], 'tins', {
    alt: ['Sweet corn tin'],
    price: 1400,
  }),
  p('cat-canned-peas', 'Canned peas', 'Canned and Packaged Foods', ['SUPERMARKET'], 'tins', {
    alt: ['Green peas tin'],
    price: 1400,
  }),
  p('cat-baked-beans', 'Baked beans', 'Canned and Packaged Foods', ['SUPERMARKET'], 'tins', {
    brand: 'Heinz',
    alt: ['Heinz baked beans'],
    price: 1900,
  }),
  p('cat-canned-mushrooms', 'Canned mushrooms', 'Canned and Packaged Foods', ['SUPERMARKET'], 'tins', {
    alt: ['Sliced mushrooms tin'],
    price: 1800,
  }),
  p('cat-canned-pineapple', 'Canned pineapple', 'Canned and Packaged Foods', ['SUPERMARKET'], 'tins', {
    alt: ['Pineapple slices tin'],
    price: 2100,
  }),
  p('cat-canned-fruit-cocktail', 'Canned fruit cocktail', 'Canned and Packaged Foods', ['SUPERMARKET'], 'tins', {
    alt: ['Mixed fruit tin'],
    price: 2200,
  }),
  p('cat-canned-coconut-milk', 'Canned coconut milk', 'Canned and Packaged Foods', ['SUPERMARKET'], 'tins', {
    alt: ['Coconut milk tin'],
    price: 2000,
  }),
  p('cat-canned-soup', 'Canned soup', 'Canned and Packaged Foods', ['SUPERMARKET'], 'tins', {
    alt: ['Tomato soup', 'Vegetable soup'],
    price: 2300,
  }),
  p('cat-peanut-butter', 'Peanut butter', 'Canned and Packaged Foods', ['SUPERMARKET'], 'bottles', {
    alt: ['Crunchy peanut butter', 'Smooth peanut butter'],
    price: 3200,
  }),
  p('cat-jam', 'Jam', 'Canned and Packaged Foods', ['SUPERMARKET'], 'bottles', {
    alt: ['Strawberry jam', 'Mixed fruit jam'],
    price: 2900,
  }),
  p('cat-chocolate-spread', 'Chocolate spread', 'Canned and Packaged Foods', ['SUPERMARKET'], 'bottles', {
    alt: ['Nutella', 'Hazelnut chocolate spread'],
    price: 4500,
  }),
  p('cat-pickles', 'Pickles', 'Canned and Packaged Foods', ['SUPERMARKET'], 'bottles', {
    alt: ['Pickled gherkins', 'Dill pickles'],
    price: 2800,
  }),
  p('cat-olives', 'Olives', 'Canned and Packaged Foods', ['SUPERMARKET'], 'bottles', {
    alt: ['Black olives', 'Green olives'],
    price: 3100,
  }),
  p('cat-canned-vegetables', 'Canned vegetables', 'Canned and Packaged Foods', ['SUPERMARKET'], 'tins', {
    alt: ['Mixed vegetables tin'],
    price: 1600,
  }),
  p('cat-packaged-seasoning', 'Packaged seasoning', 'Canned and Packaged Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Fried rice seasoning', 'Jollof seasoning mix'],
    price: 1100,
  }),
  p('cat-packaged-sauces', 'Packaged sauces', 'Canned and Packaged Foods', ['SUPERMARKET'], 'bottles', {
    alt: ['Stir-fry sauce', 'Pasta sauce', 'Sweet chili sauce'],
    price: 2700,
  }),

  // =========================================================================
  // PART 3H — FROZEN AND CHILLED FOODS
  // =========================================================================
  p('cat-frozen-vegetables', 'Frozen vegetables', 'Frozen Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Mixed frozen veg'],
    price: 2800,
  }),
  p('cat-frozen-peas', 'Frozen peas', 'Frozen Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Green peas frozen'],
    price: 2500,
  }),
  p('cat-frozen-sweet-corn', 'Frozen sweet corn', 'Frozen Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Sweet corn frozen'],
    price: 2600,
  }),
  p('cat-frozen-potatoes', 'Frozen potatoes', 'Frozen Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Frozen diced potatoes'],
    price: 3400,
  }),
  p('cat-frozen-chips', 'Frozen chips', 'Frozen Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Frozen French fries'],
    price: 4200,
  }),
  p('cat-frozen-pizza', 'Frozen pizza', 'Frozen Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Margherita frozen pizza', 'Cheese pizza'],
    price: 6500,
  }),
  p('cat-frozen-spring-rolls', 'Frozen spring rolls', 'Frozen Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Vegetable spring rolls', 'Samosa pack'],
    price: 3800,
  }),
  p('cat-frozen-snacks', 'Frozen snacks', 'Frozen Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Frozen puff pastry', 'Frozen samosas'],
    price: 3500,
  }),
  p('cat-frozen-desserts', 'Frozen desserts', 'Frozen Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Frozen waffles', 'Cheesecake'],
    price: 4800,
  }),
  p('cat-ice-cream', 'Ice cream', 'Frozen Foods', ['SUPERMARKET'], 'L', {
    alt: ['FanIce', 'Supreme Ice Cream', 'Vanilla ice cream'],
    price: 4500,
  }),
  p('cat-chilled-packaged-food', 'Chilled packaged food products', 'Frozen Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Chilled coleslaw', 'Chilled dough'],
    price: 3200,
  }),

  // =========================================================================
  // PART 3E — DRINKS AND BEVERAGES
  // =========================================================================
  p('cat-bottled-water', 'Bottled water', 'Bottled and Sachet Water', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'Eva',
    alt: ['Eva water', 'Nestle Pure Life', 'Aquafina', 'Table water'],
    price: 2800,
  }),
  p('cat-sachet-water', 'Sachet water', 'Bottled and Sachet Water', ['MARKET', 'SUPERMARKET'], 'bags', {
    alt: ['Pure water', 'Bag of sachet water'],
    price: 400,
  }),
  p('cat-coca-cola', 'Coca-Cola', 'Soft Drinks', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'Coca-Cola',
    alt: ['Coke', 'Coca Cola PET', 'Coke Zero'],
    price: 4200,
  }),
  p('cat-fanta', 'Fanta', 'Soft Drinks', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'Fanta',
    alt: ['Fanta Orange'],
    price: 4000,
  }),
  p('cat-sprite', 'Sprite', 'Soft Drinks', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'Sprite',
    alt: ['Sprite Lemon-Lime'],
    price: 4000,
  }),
  p('cat-pepsi', 'Pepsi', 'Soft Drinks', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'Pepsi',
    alt: ['Pepsi Cola'],
    price: 3900,
  }),
  p('cat-7up', '7Up', 'Soft Drinks', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: '7Up',
    alt: ['Seven Up'],
    price: 3900,
  }),
  p('cat-malt-drinks', 'Malt drinks', 'Malt Drinks', ['SUPERMARKET', 'MARKET'], 'packs', {
    alt: ['Non-alcoholic malt', 'Beta Malt', 'Grand Malt'],
    price: 5400,
  }),
  p('cat-maltina', 'Maltina', 'Malt Drinks', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'Maltina',
    alt: ['Maltina Classic', 'Maltina Can'],
    price: 6200,
  }),
  p('cat-amstel-malta', 'Amstel Malta', 'Malt Drinks', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'Amstel Malta',
    alt: ['Amstel', 'Amstel Malta Ultra'],
    price: 6400,
  }),
  p('cat-chivita', 'Chivita', 'Fruit Juices', ['SUPERMARKET'], 'packs', {
    brand: 'Chivita',
    alt: ['Chivita 100%', 'Chivita Active', 'Chi Exotic'],
    price: 1800,
  }),
  p('cat-five-alive', 'Five Alive', 'Fruit Juices', ['SUPERMARKET'], 'packs', {
    brand: 'Five Alive',
    alt: ['5 Alive', 'Five Alive Pulpy', 'Five Alive Citrus'],
    price: 1700,
  }),
  p('cat-hollandia-juice', 'Hollandia juice', 'Fruit Juices', ['SUPERMARKET'], 'packs', {
    brand: 'Hollandia',
    alt: ['Chivita Hollandia', 'Hollandia Pineapple'],
    price: 1800,
  }),
  p('cat-fruit-juice', 'Fruit juice', 'Fruit Juices', ['SUPERMARKET'], 'L', {
    alt: ['Packaged fruit juice'],
    price: 1700,
  }),
  p('cat-orange-juice', 'Orange juice', 'Fruit Juices', ['SUPERMARKET'], 'L', {
    alt: ['100% orange juice'],
    price: 2200,
  }),
  p('cat-apple-juice', 'Apple juice', 'Fruit Juices', ['SUPERMARKET'], 'L', {
    alt: ['100% apple juice'],
    price: 2200,
  }),
  p('cat-ribena', 'Ribena', 'Fruit Juices', ['SUPERMARKET'], 'bottles', {
    brand: 'Ribena',
    alt: ['Ribena Blackcurrant'],
    price: 2900,
  }),
  p('cat-lucozade', 'Lucozade', 'Fruit Juices', ['SUPERMARKET'], 'bottles', {
    brand: 'Lucozade',
    alt: ['Lucozade Boost'],
    price: 1500,
  }),
  p('cat-tea', 'Tea', 'Tea and Coffee', ['SUPERMARKET'], 'packs', {
    brand: 'Lipton',
    alt: ['Lipton Yellow Label', 'Top Tea', 'Tea bags'],
    price: 1400,
  }),
  p('cat-green-tea', 'Green tea', 'Tea and Coffee', ['SUPERMARKET'], 'packs', {
    alt: ['Herbal green tea'],
    price: 2400,
  }),
  p('cat-coffee', 'Coffee', 'Tea and Coffee', ['SUPERMARKET'], 'bottles', {
    brand: 'Nescafe',
    alt: ['Nescafe Classic', 'Instant coffee', 'Nescafe 3-in-1'],
    price: 3800,
  }),
  p('cat-milo', 'Milo', 'Breakfast Beverages', ['SUPERMARKET'], 'tins', {
    brand: 'Nestle Milo',
    alt: ['Milo refill', 'Milo tin'],
    price: 4800,
  }),
  p('cat-bournvita', 'Bournvita', 'Breakfast Beverages', ['SUPERMARKET'], 'tins', {
    brand: 'Cadbury Bournvita',
    alt: ['Bournvita jar', 'Bournvita refill'],
    price: 4400,
  }),
  p('cat-hot-chocolate', 'Hot chocolate', 'Breakfast Beverages', ['SUPERMARKET'], 'tins', {
    alt: ['Cocoa drink'],
    price: 4200,
  }),
  p('cat-drinking-chocolate', 'Drinking chocolate', 'Breakfast Beverages', ['SUPERMARKET'], 'tins', {
    alt: ['Cadbury drinking chocolate', 'Ovaltine'],
    price: 4200,
  }),
  p('cat-powdered-beverages', 'Powdered beverage mixes', 'Breakfast Beverages', ['SUPERMARKET'], 'packs', {
    alt: ['Checkers custard', 'Soya milk powder', 'Ice tea mix'],
    price: 2600,
  }),

  // =========================================================================
  // PART 3F & 3G — SNACKS, BISCUITS, BREAKFAST & CEREALS
  // =========================================================================
  p('cat-kuli-kuli', 'Kuli-Kuli', 'Snacks', ['MARKET'], 'packs', {
    alt: ['Groundnut cake', 'Crunchy kuli kuli'],
    price: 1000,
  }),
  p('cat-digestive-biscuits', 'Digestive biscuits', 'Biscuits and Sweets', ['SUPERMARKET'], 'packs', {
    brand: "McVitie's",
    alt: ['McVities Digestive', 'Nasco Digestive'],
    price: 1800,
  }),
  p('cat-shortbread', 'Shortbread', 'Biscuits and Sweets', ['SUPERMARKET'], 'packs', {
    alt: ['Butter shortbread', 'Walkers shortbread'],
    price: 2600,
  }),
  p('cat-cream-crackers', 'Cream crackers', 'Biscuits and Sweets', ['SUPERMARKET'], 'packs', {
    alt: ["Jacob's cream crackers", 'Yale crackers'],
    price: 1500,
  }),
  p('cat-cookies', 'Cookies', 'Biscuits and Sweets', ['SUPERMARKET'], 'packs', {
    alt: ['Butter cookies', 'Chocolate chip cookies', 'Maryland cookies'],
    price: 2100,
  }),
  p('cat-chocolate-biscuits', 'Chocolate biscuits', 'Biscuits and Sweets', ['SUPERMARKET'], 'packs', {
    alt: ['Oreo', 'Bourbon biscuits'],
    price: 1900,
  }),
  p('cat-cream-wafers', 'Cream wafers', 'Biscuits and Sweets', ['SUPERMARKET'], 'packs', {
    alt: ['Wafer biscuits'],
    price: 1200,
  }),
  p('cat-potato-chips', 'Potato chips', 'Snacks', ['SUPERMARKET'], 'packs', {
    alt: ['Pringles', 'Lays', 'Crisps'],
    price: 2500,
  }),
  p('cat-plantain-chips', 'Plantain chips', 'Snacks', ['MARKET', 'SUPERMARKET'], 'packs', {
    alt: ['Ipekere', 'Salted plantain chips'],
    price: 1000,
  }),
  p('cat-popcorn', 'Popcorn', 'Snacks', ['SUPERMARKET'], 'packs', {
    alt: ['Microwave popcorn', 'Sweet popcorn'],
    price: 1400,
  }),
  p('cat-chocolate-bars', 'Chocolate bars', 'Biscuits and Sweets', ['SUPERMARKET'], 'pieces', {
    alt: ['Snickers', 'Dairy Milk', 'Bounty', 'Twix'],
    price: 1600,
  }),
  p('cat-sweets', 'Sweets', 'Biscuits and Sweets', ['SUPERMARKET'], 'packs', {
    alt: ['TomTom', 'Buttermint', 'Candies'],
    price: 900,
  }),
  p('cat-chewing-gum', 'Chewing gum', 'Biscuits and Sweets', ['SUPERMARKET'], 'packs', {
    alt: ['Orbit', 'Trident'],
    price: 800,
  }),
  p('cat-cakes', 'Cakes', 'Biscuits and Sweets', ['SUPERMARKET'], 'pieces', {
    alt: ['Pound cake', 'Sponge cake'],
    price: 3500,
  }),
  p('cat-cupcakes', 'Cupcakes', 'Biscuits and Sweets', ['SUPERMARKET'], 'packs', {
    alt: ['Mini cupcakes', 'Muffins'],
    price: 2800,
  }),
  p('cat-doughnuts', 'Doughnuts', 'Biscuits and Sweets', ['SUPERMARKET'], 'packs', {
    alt: ['Glazed doughnuts', 'Jam doughnuts'],
    price: 2400,
  }),
  p('cat-crackers', 'Crackers', 'Snacks', ['SUPERMARKET'], 'packs', {
    alt: ['Ritz', 'TUC crackers', 'Cheese crackers'],
    price: 1600,
  }),
  p('cat-peanuts', 'Peanuts', 'Snacks', ['SUPERMARKET', 'MARKET'], 'bottles', {
    alt: ['Burger peanuts', 'Roasted peanuts'],
    price: 1500,
  }),
  p('cat-cashew-nuts', 'Cashew nuts', 'Snacks', ['MARKET', 'SUPERMARKET'], 'packs', {
    alt: ['Roasted cashew nuts'],
    price: 4200,
  }),
  p('cat-almonds', 'Almonds', 'Snacks', ['SUPERMARKET'], 'packs', {
    alt: ['Raw almonds', 'Roasted almonds'],
    price: 5500,
  }),
  p('cat-raisins', 'Raisins', 'Snacks', ['SUPERMARKET'], 'packs', {
    alt: ['Dried raisins', 'Sultanas'],
    price: 2800,
  }),
  p('cat-granola-bars', 'Granola bars', 'Snacks', ['SUPERMARKET'], 'packs', {
    alt: ['Nature Valley', 'Oat bars'],
    price: 3200,
  }),
  p('cat-packaged-snacks', 'Packaged snacks', 'Snacks', ['SUPERMARKET'], 'packs', {
    alt: ['Chin chin', 'Cheese balls', 'Minimie chin chin'],
    price: 1200,
  }),

  // Cereals and Breakfast Foods
  p('cat-cornflakes', 'Cornflakes', 'Cereals and Breakfast Foods', ['SUPERMARKET'], 'packs', {
    brand: "Kellogg's",
    alt: ["Kellogg's Corn Flakes", 'Nasco Cornflakes'],
    price: 4200,
  }),
  p('cat-golden-morn', 'Golden Morn', 'Cereals and Breakfast Foods', ['SUPERMARKET'], 'packs', {
    brand: 'Nestle Golden Morn',
    alt: ['Golden Morn Maize'],
    price: 3600,
  }),
  p('cat-quaker-oats', 'Quaker Oats', 'Cereals and Breakfast Foods', ['SUPERMARKET'], 'tins', {
    brand: 'Quaker',
    alt: ['Oats', 'Quaker Quick Oats', 'Rolled oats'],
    price: 3800,
  }),
  p('cat-oats', 'Oats', 'Cereals and Breakfast Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Instant oats', 'Wholegrain oats'],
    price: 2900,
  }),
  p('cat-weetabix', 'Weetabix', 'Cereals and Breakfast Foods', ['SUPERMARKET'], 'packs', {
    brand: 'Weetabix',
    alt: ['Weetabix Original'],
    price: 4800,
  }),
  p('cat-granola', 'Granola', 'Cereals and Breakfast Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Honey oat granola'],
    price: 4500,
  }),
  p('cat-custard-powder', 'Custard powder', 'Cereals and Breakfast Foods', ['SUPERMARKET'], 'tins', {
    brand: 'Checkers',
    alt: ['Custard', 'Checkers Custard', 'Bird’s Custard'],
    price: 2800,
  }),
  p('cat-breakfast-cereal', 'Breakfast cereal', 'Cereals and Breakfast Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Coco Pops', 'Frosties', 'Muesli'],
    price: 4200,
  }),
  p('cat-breakfast-porridge-mix', 'Breakfast porridge mix', 'Cereals and Breakfast Foods', ['SUPERMARKET'], 'packs', {
    alt: ['Tom Brown', 'Ogi mix'],
    price: 2600,
  }),
  p('cat-bread', 'Bread', 'Cereals and Breakfast Foods', ['SUPERMARKET', 'MARKET'], 'pieces', {
    alt: ['Family loaf', 'Agege bread'],
    price: 1600,
  }),
  p('cat-toast-bread', 'Toast bread', 'Cereals and Breakfast Foods', ['SUPERMARKET'], 'pieces', {
    alt: ['Milk toast bread'],
    price: 1800,
  }),
  p('cat-sliced-bread', 'Sliced bread', 'Cereals and Breakfast Foods', ['SUPERMARKET'], 'pieces', {
    alt: ['White sliced loaf'],
    price: 1800,
  }),
  p('cat-whole-wheat-bread', 'Whole wheat bread', 'Cereals and Breakfast Foods', ['SUPERMARKET'], 'pieces', {
    alt: ['Wheat bread', 'Brown bread'],
    price: 2200,
  }),
  p('cat-syrup', 'Syrup', 'Cereals and Breakfast Foods', ['SUPERMARKET'], 'bottles', {
    alt: ['Pancake syrup', 'Maple syrup'],
    price: 3200,
  }),
  p('cat-breakfast-spreads', 'Breakfast spreads', 'Cereals and Breakfast Foods', ['SUPERMARKET'], 'bottles', {
    alt: ['Sandwich spread', 'Cream cheese spread'],
    price: 2800,
  }),

  // =========================================================================
  // PART 2F & HOUSEHOLD PRODUCTS (CLEANING, LAUNDRY, KITCHEN, PAPER, STORAGE)
  // =========================================================================
  p('cat-ariel-detergent', 'Ariel detergent', 'Laundry Products', ['SUPERMARKET'], 'packs', {
    brand: 'Ariel',
    alt: ['Ariel washing powder', 'Ariel machine wash'],
    price: 3800,
  }),
  p('cat-omo-detergent', 'OMO detergent', 'Laundry Products', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'OMO',
    alt: ['Omo washing powder', 'Omo fast action'],
    price: 3400,
  }),
  p('cat-viva-detergent', 'Viva detergent', 'Laundry Products', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'Viva',
    alt: ['Viva Plus detergent'],
    price: 3200,
  }),
  p('cat-hypo-bleach', 'Hypo bleach', 'Cleaning Supplies', ['SUPERMARKET', 'MARKET'], 'bottles', {
    brand: 'Hypo',
    alt: ['Hypo super bleach', 'Hypo sachet'],
    price: 1400,
  }),
  p('cat-dettol', 'Dettol antiseptic & cleaner', 'Cleaning Supplies', ['SUPERMARKET'], 'bottles', {
    brand: 'Dettol',
    alt: ['Dettol liquid', 'Dettol disinfectant'],
    price: 3200,
  }),
  p('cat-harpic', 'Harpic toilet cleaner', 'Cleaning Supplies', ['SUPERMARKET'], 'bottles', {
    brand: 'Harpic',
    alt: ['Harpic power plus'],
    price: 2400,
  }),
  p('cat-morning-fresh', 'Morning Fresh dishwashing liquid', 'Cleaning Supplies', ['SUPERMARKET'], 'bottles', {
    brand: 'Morning Fresh',
    alt: ['Dishwashing soap', 'Mama Lemon'],
    price: 2100,
  }),
  p('cat-mortein', 'Mortein insecticide', 'Household Essentials', ['SUPERMARKET'], 'bottles', {
    brand: 'Mortein',
    alt: ['Baygon', 'Raid spray'],
    price: 3500,
  }),
  p('cat-floor-cleaner', 'Floor & surface disinfectant', 'Cleaning Supplies', ['SUPERMARKET'], 'bottles', {
    alt: ['Izal', 'Pine disinfectant', 'Airwick'],
    price: 2500,
  }),
  p('cat-dish-sponge', 'Dish sponge & scouring pad', 'Cleaning Supplies', ['MARKET', 'SUPERMARKET'], 'packs', {
    alt: ['Iron sponge', 'Foam sponge'],
    price: 900,
  }),
  p('cat-fabric-softener', 'Fabric softener', 'Laundry Products', ['SUPERMARKET'], 'bottles', {
    alt: ['Comfort softener', 'So Klin softener'],
    price: 3100,
  }),
  p('cat-laundry-bar-soap', 'Laundry bar soap', 'Laundry Products', ['MARKET', 'SUPERMARKET'], 'pieces', {
    alt: ['Canoe soap', 'B29 soap'],
    price: 800,
  }),
  p('cat-aluminium-foil', 'Aluminium foil', 'Kitchen Supplies', ['SUPERMARKET'], 'rolls', {
    alt: ['Foil paper'],
    price: 2200,
  }),
  p('cat-cling-film', 'Cling film', 'Kitchen Supplies', ['SUPERMARKET'], 'rolls', {
    alt: ['Plastic wrap'],
    price: 1900,
  }),
  p('cat-trash-bags', 'Trash bags', 'Kitchen Supplies', ['SUPERMARKET', 'MARKET'], 'rolls', {
    alt: ['Refuse bags', 'Bin liners'],
    price: 1600,
  }),
  p('cat-food-storage-bags', 'Food storage bags', 'Storage and Organisation', ['MARKET', 'SUPERMARKET'], 'packs', {
    alt: ['Ziplock bags', 'Nylon food bags', 'Freezer bags'],
    price: 1500,
  }),
  p('cat-packaging-materials', 'Foodstuff packaging materials', 'Storage and Organisation', ['MARKET'], 'packs', {
    alt: ['Takeaway packs', 'Plastic containers', 'Rubber bags'],
    price: 1800,
  }),
  p('cat-storage-containers', 'Airtight food storage containers', 'Storage and Organisation', ['SUPERMARKET'], 'pieces', {
    alt: ['Pantry jars', 'Food bowls'],
    price: 3500,
  }),
  p('cat-toilet-paper', 'Toilet paper', 'Paper Products', ['SUPERMARKET', 'MARKET'], 'rolls', {
    alt: ['Tissue roll', 'Rose tissue'],
    price: 3800,
  }),
  p('cat-kitchen-towels', 'Kitchen paper towels', 'Paper Products', ['SUPERMARKET'], 'rolls', {
    alt: ['Kitchen tissue roll'],
    price: 2400,
  }),
  p('cat-serviettes', 'Serviettes & facial tissues', 'Paper Products', ['SUPERMARKET'], 'packs', {
    alt: ['Napkins', 'Tissue box'],
    price: 1500,
  }),
  p('cat-air-freshener', 'Room air freshener', 'Household Essentials', ['SUPERMARKET'], 'bottles', {
    alt: ['Air Wick', 'Glade spray'],
    price: 2600,
  }),
  p('cat-batteries', 'Alkaline batteries', 'Household Essentials', ['SUPERMARKET', 'MARKET'], 'packs', {
    alt: ['AA batteries', 'AAA batteries', 'Duracell'],
    price: 1800,
  }),
  p('cat-matches-lighter', 'Matches & gas lighter', 'Household Essentials', ['MARKET', 'SUPERMARKET'], 'packs', {
    alt: ['Safety matches', 'Kitchen lighter'],
    price: 600,
  }),

  // Other Traditional Market Essentials (Part 2F explicit coverage)
  p('cat-dried-ingredients', 'Dried ingredients', 'Spices and Seasonings', ['MARKET'], 'kg', {
    alt: ['Dried soup ingredients', 'Sun-dried vegetables'],
    price: 2500,
  }),
  p('cat-local-food-ingredients', 'Local food ingredients', 'Grains and Staples', ['MARKET'], 'kg', {
    alt: ['Achi', 'Ofor', 'Ukpo thickener'],
    price: 2200,
  }),
  p('cat-traditional-cooking-ingredients', 'Traditional cooking ingredients', 'Spices and Seasonings', ['MARKET'], 'packs', {
    alt: ['Soup thickeners', 'Local condiment bundle'],
    price: 2000,
  }),
  p('cat-local-spices', 'Local spices', 'Spices and Seasonings', ['MARKET'], 'packs', {
    alt: ['Nutmeg', 'Cloves', 'Kanafuru', 'Ataare'],
    price: 1200,
  }),
  p('cat-local-grains-seeds', 'Local grains and seeds', 'Grains and Staples', ['MARKET'], 'kg', {
    alt: ['Sesame seeds', 'Beniseed', 'Tigernuts', 'Aya', 'Ofio'],
    price: 2200,
  }),
  p('cat-common-foodstuff', 'Other common household foodstuff products', 'Grains and Staples', ['MARKET'], 'packs', {
    alt: ['Assorted market foodstuff'],
    price: 2500,
  }),

  // =========================================================================
  // PERSONAL AND FAMILY CARE CATEGORIES
  // =========================================================================
  p('cat-bathing-soap', 'Bathing soap', 'Toiletries', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'Dettol',
    alt: ['Dettol soap', 'Lux soap', 'Premier Cool', 'Dudu Osun'],
    price: 2400,
  }),
  p('cat-body-wash', 'Shower gel & body wash', 'Personal Care', ['SUPERMARKET'], 'bottles', {
    alt: ['Nivea shower gel', 'Dove body wash'],
    price: 4500,
  }),
  p('cat-body-lotion', 'Body lotion & moisturiser', 'Personal Care', ['SUPERMARKET'], 'bottles', {
    brand: 'Nivea',
    alt: ['Nivea lotion', 'Vaseline lotion'],
    price: 4800,
  }),
  p('cat-deodorant', 'Deodorant & roll-on', 'Personal Care', ['SUPERMARKET'], 'bottles', {
    brand: 'Nivea',
    alt: ['Nivea roll-on', 'Sure spray'],
    price: 2600,
  }),
  p('cat-vaseline', 'Petroleum jelly', 'Personal Care', ['SUPERMARKET', 'MARKET'], 'bottles', {
    brand: 'Vaseline',
    alt: ['Vaseline Blue Seal'],
    price: 1800,
  }),
  p('cat-sanitary-pads', 'Sanitary pads', 'Toiletries', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'Always',
    alt: ['Always Ultra', 'Virony pads'],
    price: 1600,
  }),
  p('cat-wet-wipes', 'Wet wipes', 'Toiletries', ['SUPERMARKET'], 'packs', {
    alt: ['Antibacterial wipes', 'Personal wipes'],
    price: 1500,
  }),
  p('cat-shampoo', 'Hair shampoo', 'Hair Care', ['SUPERMARKET'], 'bottles', {
    alt: ['Anti-dandruff shampoo', 'Moisturising shampoo'],
    price: 3800,
  }),
  p('cat-hair-conditioner', 'Hair conditioner', 'Hair Care', ['SUPERMARKET'], 'bottles', {
    alt: ['Deep conditioner', 'Leave-in conditioner'],
    price: 3800,
  }),
  p('cat-hair-cream', 'Hair cream & natural oil', 'Hair Care', ['SUPERMARKET', 'MARKET'], 'bottles', {
    alt: ['Shea butter', 'Ori', 'Soul Mate'],
    price: 2200,
  }),
  p('cat-toothpaste', 'Toothpaste', 'Oral Care', ['SUPERMARKET', 'MARKET'], 'tubes', {
    brand: 'Close-Up',
    alt: ['Oral-B toothpaste', 'Colgate', 'Close-Up', 'Pepsodent'],
    price: 1400,
  }),
  p('cat-toothbrush', 'Toothbrush', 'Oral Care', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'Oral-B',
    alt: ['Soft toothbrush', 'Medium toothbrush'],
    price: 1200,
  }),
  p('cat-mouthwash', 'Mouthwash', 'Oral Care', ['SUPERMARKET'], 'bottles', {
    alt: ['Listerine', 'Oral-B rinse'],
    price: 3400,
  }),
  p('cat-baby-diapers', 'Baby diapers', 'Baby Products', ['SUPERMARKET', 'MARKET'], 'packs', {
    brand: 'Pampers',
    alt: ['Pampers', 'Huggies', 'Molfix diapers'],
    price: 7500,
  }),
  p('cat-baby-wipes', 'Baby wipes', 'Baby Products', ['SUPERMARKET'], 'packs', {
    alt: ['Huggies wipes', 'Gentle baby wipes'],
    price: 1800,
  }),
  p('cat-baby-cereal', 'Baby cereal & formula', 'Baby Products', ['SUPERMARKET'], 'tins', {
    brand: 'Cerelac',
    alt: ['Nestle Cerelac', 'NAN formula', 'SMA Gold'],
    price: 6200,
  }),
  p('cat-paracetamol', 'Paracetamol', 'Healthcare Essentials', ['SUPERMARKET', 'MARKET'], 'packs', {
    alt: ['Panadol', 'Emzor Paracetamol'],
    price: 600,
  }),
  p('cat-vitamin-c', 'Vitamin C tablets', 'Healthcare Essentials', ['SUPERMARKET'], 'packs', {
    alt: ['Emzor Vitamin C', 'Ascorbic acid'],
    price: 1100,
  }),
  p('cat-hand-sanitizer', 'Hand sanitizer', 'Healthcare Essentials', ['SUPERMARKET'], 'bottles', {
    alt: ['Alcohol gel sanitizer'],
    price: 1500,
  }),
  p('cat-first-aid-plasters', 'First aid plasters & cotton wool', 'Healthcare Essentials', ['SUPERMARKET'], 'packs', {
    alt: ['Bandages', 'Adhesive strips'],
    price: 1400,
  }),

  // =========================================================================
  // NIGERIAN PROTEINS — MEAT & POULTRY
  // =========================================================================
  p('cat-chicken-soft', 'Chicken (Soft / Broiler)', 'Meat and poultry', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Soft chicken', 'Broiler chicken', 'Fresh chicken cuts'],
    price: 4500,
  }),
  p('cat-chicken-hard', 'Chicken (Old Layer / Hard)', 'Meat and poultry', ['MARKET'], 'kg', {
    alt: ['Old layer chicken', 'Hard chicken', 'Local chicken'],
    price: 5200,
  }),
  p('cat-turkey-wings', 'Turkey wings', 'Meat and poultry', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Turkey parts', 'Turkey chunks'],
    price: 6800,
  }),
  p('cat-fresh-beef', 'Fresh beef (Stew cut)', 'Meat and poultry', ['MARKET'], 'kg', {
    alt: ['Stewing beef', 'Cow meat', 'Eran malu'],
    price: 4800,
  }),
  p('cat-beef-brisket', 'Beef brisket & bones', 'Meat and poultry', ['MARKET'], 'kg', {
    alt: ['Soup beef', 'Bone-in beef'],
    price: 4200,
  }),
  p('cat-goat-meat', 'Goat meat (Ogunfe)', 'Meat and poultry', ['MARKET'], 'kg', {
    alt: ['Ogunfe', 'Asun goat meat', 'Eran ewure'],
    price: 6500,
  }),
  p('cat-shaki-tripe', 'Shaki (Beef tripe)', 'Meat and poultry', ['MARKET'], 'kg', {
    alt: ['Beef tripe', 'Towel shaki', 'Inu eran'],
    price: 4500,
  }),
  p('cat-cow-leg', 'Cow leg & tail', 'Meat and poultry', ['MARKET'], 'pieces', {
    alt: ['Bokoto', 'Cow foot', 'Oxtail'],
    price: 7500,
  }),
  p('cat-ponmo-soft', 'Ponmo (Cow skin)', 'Meat and poultry', ['MARKET'], 'pieces', {
    alt: ['Brown ponmo', 'White ponmo', 'Kanda', 'Cow skin'],
    price: 1200,
  }),
  p('cat-eggs-crate', 'Eggs (Crate of 30)', 'Meat and poultry', ['MARKET', 'SUPERMARKET'], 'crates', {
    alt: ['Crate of eggs', 'Fresh farm eggs'],
    price: 5800,
  }),

  // =========================================================================
  // NIGERIAN PROTEINS — FISH & SEAFOOD
  // =========================================================================
  p('cat-titus-mackerel', 'Titus fish (Mackerel)', 'Fish and seafood', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Titus mackerel', 'Ice fish', 'Frozen mackerel'],
    price: 3600,
  }),
  p('cat-catfish-fresh', 'Fresh catfish', 'Fish and seafood', ['MARKET'], 'kg', {
    alt: ['Live catfish', 'Point and kill', 'Eja aro'],
    price: 4200,
  }),
  p('cat-croaker-fish', 'Croaker fish', 'Fish and seafood', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Fresh croaker', 'White fish'],
    price: 5500,
  }),
  p('cat-tilapia-fresh', 'Tilapia fish', 'Fish and seafood', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Fresh tilapia'],
    price: 3800,
  }),
  p('cat-stockfish-body', 'Stockfish (Okporoko)', 'Fish and seafood', ['MARKET'], 'pieces', {
    alt: ['Okporoko', 'Cod stockfish', 'Stockfish ear', 'Stockfish head'],
    price: 8500,
  }),
  p('cat-smoked-catfish', 'Smoked / Dried catfish', 'Fish and seafood', ['MARKET'], 'pieces', {
    alt: ['Mangala fish', 'Dry fish', 'Smoked eja aro'],
    price: 3500,
  }),
  p('cat-periwinkle', 'Periwinkle', 'Fish and seafood', ['MARKET'], 'cups', {
    alt: ['Shelled periwinkle', 'Mfi', 'Samu'],
    price: 1500,
  }),

  // =========================================================================
  // SWALLOWS & NIGERIAN FLOURS
  // =========================================================================
  p('cat-amala-yam-flour', 'Amala (Yam flour / Elubo)', 'Swallows', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Elubo isu', 'Black amala', 'Yam swallow flour'],
    price: 2400,
  }),
  p('cat-amala-plantain-flour', 'Plantain flour (Amala)', 'Swallows', ['MARKET', 'SUPERMARKET'], 'kg', {
    alt: ['Unripe plantain flour', 'Elubo ogede'],
    price: 3200,
  }),
  p('cat-fufu-akpu', 'Fufu (Akpu / Cassava swallow)', 'Swallows', ['MARKET'], 'packs', {
    alt: ['Akpu', 'Loi-loi', 'Wet cassava fufu', 'Pounded fufu'],
    price: 1000,
  }),
  p('cat-pounded-yam-flour', 'Pounded yam flour (Poundo)', 'Swallows', ['SUPERMARKET', 'MARKET'], 'bags', {
    brand: 'Golden Penny',
    alt: ['Poundo yam', 'Pounded yam mix', 'GP Poundo'],
    price: 4200,
  }),
  p('cat-wheat-swallow', 'Wheat flour swallow', 'Swallows', ['SUPERMARKET', 'MARKET'], 'bags', {
    brand: 'Golden Penny',
    alt: ['Golden Penny Wheat', 'Whole wheat swallow'],
    price: 3600,
  }),
  p('cat-tuwo-shinkafa-rice', 'Tuwo shinkafa (Tuwo rice)', 'Swallows', ['MARKET'], 'kg', {
    alt: ['Masa rice', 'Tuwo rice flour'],
    price: 2100,
  }),

  // =========================================================================
  // TUBERS & ROOTS
  // =========================================================================
  p('cat-yam-tubers', 'Yam tubers', 'Tubers and staples', ['MARKET'], 'tubers', {
    alt: ['White yam', 'Abakaliki yam', 'Benue yam', 'Isu'],
    price: 3500,
  }),
  p('cat-sweet-potatoes', 'Sweet potatoes', 'Tubers and staples', ['MARKET'], 'kg', {
    alt: ['Red sweet potato', 'Anamo', 'Odunkun'],
    price: 1800,
  }),
  p('cat-plantains-ripe-unripe', 'Plantains (Ripe & Unripe)', 'Tubers and staples', ['MARKET'], 'bunches', {
    alt: ['Ogede agbagba', 'Green plantain', 'Yellow ripe plantain'],
    price: 3000,
  }),
  p('cat-cocoyam', 'Cocoyam (Ede)', 'Tubers and staples', ['MARKET'], 'kg', {
    alt: ['Taro', 'Soup thickening cocoyam', 'Ede ofe'],
    price: 2200,
  }),

  // =========================================================================
  // SOUP INGREDIENTS & LOCAL DELICACIES
  // =========================================================================
  p('cat-egusi-melon-seeds', 'Egusi (Melon seeds)', 'Soup ingredients', ['MARKET'], 'kg', {
    alt: ['Hand-peeled egusi', 'Ground egusi', 'Melon seed'],
    price: 4200,
  }),
  p('cat-ogbono-seeds', 'Ogbono seeds (Dika nut)', 'Soup ingredients', ['MARKET'], 'kg', {
    alt: ['Draw soup seeds', 'Ground ogbono', 'Apon'],
    price: 5800,
  }),
  p('cat-locust-beans-iru', 'Locust beans (Iru / Dawadawa)', 'Soup ingredients', ['MARKET'], 'packs', {
    alt: ['Iru woro', 'Iru pete', 'Fermented locust beans', 'Dawadawa'],
    price: 800,
  }),
  p('cat-uziza-leaves', 'Uziza leaves & seeds', 'Soup ingredients', ['MARKET'], 'bunches', {
    alt: ['Hot leaf', 'Piper guineense', 'Uziza seeds'],
    price: 700,
  }),
  p('cat-utazi-leaves', 'Utazi leaves', 'Soup ingredients', ['MARKET'], 'bunches', {
    alt: ['Bitter pepper leaf', 'Gangronema'],
    price: 600,
  }),
  p('cat-afang-leaves', 'Afang leaves (Ukazi)', 'Soup ingredients', ['MARKET'], 'bunches', {
    alt: ['Ukazi leaves', 'Gnetum africanum', 'Sliced afang'],
    price: 1200,
  }),
  p('cat-oha-leaves', 'Oha leaves', 'Soup ingredients', ['MARKET'], 'bunches', {
    alt: ['Ora leaves', 'Pterocarpus'],
    price: 800,
  }),
  p('cat-ewedu-leaves', 'Ewedu leaves (Jute)', 'Soup ingredients', ['MARKET'], 'bunches', {
    alt: ['Jute mallow', 'Ayoyo', 'Kerenke'],
    price: 500,
  }),
  p('cat-okpei-local-seasoning', 'Okpei (Traditional soup seasoning)', 'Soup ingredients', ['MARKET'], 'pieces', {
    alt: ['Okpiye', 'Castor seed seasoning'],
    price: 600,
  }),

  // =========================================================================
  // BREAD & BAKERY
  // =========================================================================
  p('cat-agege-bread', 'Agege bread', 'Bread and bakery', ['MARKET', 'SUPERMARKET'], 'loaves', {
    alt: ['Nigerian bakery bread', 'Uncut bread', 'Soft white bread'],
    price: 900,
  }),
  p('cat-sliced-bread', 'Sliced family bread', 'Bread and bakery', ['SUPERMARKET'], 'loaves', {
    brand: 'Valu / Bakers',
    alt: ['Sandwich bread', 'Wheat sliced bread'],
    price: 1200,
  }),

  // =========================================================================
  // CONDIMENTS & SALAD INGREDIENTS
  // =========================================================================
  p('cat-mayonnaise', 'Mayonnaise', 'Condiments', ['SUPERMARKET'], 'bottles', {
    brand: 'Bama',
    alt: ['Bama Mayo', 'Heinz Mayonnaise', 'Real Mayonnaise'],
    price: 2800,
  }),
  p('cat-salad-cream', 'Salad cream', 'Condiments', ['SUPERMARKET'], 'bottles', {
    brand: 'Heinz',
    alt: ['Heinz Salad Cream'],
    price: 3200,
  }),
  p('cat-ketchup', 'Tomato ketchup', 'Condiments', ['SUPERMARKET'], 'bottles', {
    brand: 'Heinz',
    alt: ['Tomato sauce'],
    price: 2100,
  }),
];

export const DEFAULT_CATALOGUE_PRODUCTS: CatalogProduct[] = SEED_SPECS.map((spec) => ({
  id: spec.id,
  name: spec.name,
  category: spec.category,
  availablePlaces: spec.places,
  brand: spec.brand,
  defaultUnit: spec.unit,
  alternativeNames: spec.alt ?? [],
  estimatedPrice: spec.price,
  isActive: true,
  isCustom: false,
}));
