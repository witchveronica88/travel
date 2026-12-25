/* 본보기 카드: 종류마다 하나 이상. 새 카드를 쓸 때 모양과 글투를 여기서 따라 한다. 칸의 뜻은 ../SKILL.md 3장.
   주소 · 영업시간 · 전화 · 평점 · 지도 · 위치는 place.js --add가 채운 것이다 */
module.exports = [
  /* ---------- 장소 ---------- */
  {
    id: 'bazaar', tab: '장소', group: '시장·다리',
    title: '이집션 바자르',
    area: '에미뇌뉘',
    about: [ // 무엇인지 → 누가 · 언제 · 왜 지었나 → 지금은 어떤 곳인가. 문단 하나에 이야기 하나
      '향신료와 차, 로쿰(젤리 과자) 가게가 늘어선 1660년대의 시장이다.',
      '이름은 ‘이집트 시장’이라는 뜻이다. 오스만 영토였던 이집트에서 세금과 물건이 들어와 붙은 이름이라고 한다.',
      '1660~1664년에 바로 옆 새 모스크(예니 자미)를 꾸려 갈 돈을 마련하려고 지었다. 가게 임대료로 모스크의 자선 사업을 했다.',
      'L자 모양 건물 안에 가게가 줄지어 있다. 향신료, 말린 과일, 차, 꿀, 로쿰이 대표 상품이다.'
    ],
    memo: ['로쿰은 맛을 보고 고른다. 가게마다 맛과 값이 다르다.'],
    local: 'Mısır Çarşısı',
    address: 'Rüstem Paşa, 34116 Fatih/İstanbul, Türkiye',
    hours: '매일 08:00~19:30',
    price: '무료',
    caution: ['견과류가 든 로쿰이 많아 알레르기가 있으면 재료를 먼저 묻는다.'],
    map: 'https://www.google.com/maps/search/?api=1&query=M%C4%B1s%C4%B1r%20%C3%87ar%C5%9F%C4%B1s%C4%B1&query_place_id=ChIJn9t8b-u5yhQRXVCwl43vu0Q',
    pos: [41.0165, 28.97052]
  },
  {
    id: 'bridge', tab: '장소', group: '시장·다리',
    title: '갈라타 다리',
    area: '카라쾨이~에미뇌뉘',
    about: [
      '낚시꾼 위로 걷고 식당가 아래를 보는 다리다.',
      '카라쾨이와 에미뇌뉘를 잇고 골든혼을 가로지른다. 19세기 후반부터 튀르키예 문학과 영화에 자주 등장했다.'
    ],
    memo: ['다리 위에서 구시가지와 신시가지를 양쪽으로 나눠 볼 수 있다.'],
    local: 'Galata Köprüsü',
    address: 'Kemankeş Karamustafa Paşa, Galata Köprüsü, 34425 Beyoğlu/İstanbul, Türkiye',
    hours: '24시간',
    price: '무료',
    caution: ['낚싯줄과 떨어져 걷는다. 바늘에 다칠 수 있다.'],
    map: 'https://www.google.com/maps/search/?api=1&query=Galata%20K%C3%B6pr%C3%BCs%C3%BC&query_place_id=ChIJG4dgweu5yhQRoGk4YDz4AJU',
    pos: [41.02002, 28.97322]
  },
  {
    id: 'loti', tab: '장소', group: '공원',
    title: '피에르 로티 언덕',
    area: '에위프',
    about: [
      '골든혼과 구시가지의 모스크 지붕이 한눈에 보이는 전망 언덕이다.',
      '피에르 로티(1850~1923)는 프랑스 해군 장교이자 소설가다. 이스탄불에서 만난 여인과의 사랑을 쓴 소설 『아지야데』(1879)로 유명하다.',
      '그가 소설을 쓰며 자주 올랐다고 전해져 찻집과 언덕 모두 그의 이름으로 불린다.'
    ],
    memo: ['케이블카를 타거나 묘지 사이 길을 걸어 오른다.', '일몰 시간대에는 케이블카 줄이 30~40분 넘게 길어진다는 후기가 있다.'],
    local: 'Pierre Loti Tepesi',
    address: 'Pierre Loti Tepesi Turistik Tesisleri, Merkez, Balmumcu Sk., 34050 Eyüpsultan/İstanbul, Türkiye',
    hours: '매일 07:00~24:00',
    price: '걸어가면 무료 · 케이블카는 교통카드',
    rows: [['케이블카', '약 384m · 약 3분']], // 정해진 칸에 없는 정보만 rows로
    caution: ['케이블카는 바람이나 점검으로 멈출 때가 있다. 멈추면 걸어서 오르내린다.'],
    map: 'https://www.google.com/maps/search/?api=1&query=Pierre%20Loti%20Tepesi&query_place_id=ChIJcSSWkbywyhQRJLkb04VnrPM',
    pos: [41.05393, 28.93324]
  },

  /* ---------- 맛집: 끼니 카드의 place(정한 곳)나 rel(후보)에 붙는다 ---------- */
  {
    id: 'sehzade', tab: '맛집', group: '구시가지',
    title: '셰흐자데 자 케밥',
    area: '시르케지', level: '가성비',
    about: ['가로로 돌려 구운 양고기를 작은 꼬치에 담아 내는 에르주룸식 케밥 전문점이다.'],
    memo: ['처음에는 1인 한두 꼬치만 시키고 모자라면 더 시킨다.'],
    local: 'Şehzade Cağ Kebap',
    rating: 4.2,
    address: 'Hoca Paşa, Hocapaşa Camii Sok. No:6 D:4, 34110 Fatih/İstanbul, Türkiye',
    hours: '월~토 10:00~22:30 · 일 11:00~22:00',
    phone: '+90 212 520 33 61',
    map: 'https://www.google.com/maps/search/?api=1&query=%C5%9Eehzade%20Ca%C4%9F%20Kebap&query_place_id=ChIJv3aAepW5yhQR90RTnawmMTo',
    pos: [41.01398, 28.97526],
    photo: 'cag' // 가게 사진이 없으면 음식 카드의 사진을 빌려 쓴다. 설명에 (예시 사진)이 저절로 붙는다
  },
  {
    id: 'mehmet', tab: '맛집', group: '카라쾨이',
    title: '메흐메트 우스타 발륵 뒤륌',
    local: 'Sokak Lezzeti Tarihi Balık Dürümcü Mehmet Usta',
    area: '카라쾨이', level: '가성비',
    about: ['구운 고등어를 채소와 함께 얇은 빵에 말아 주는 길거리 맛집이다.', '줄이 길어도 빨리 줄어드는 편이다.'],
    rating: 4.3,
    address: 'Hacımimi, Necatibey Cd. 71B, 34425 Beyoğlu/İstanbul, Türkiye',
    hours: '월~금 09:00~00:30 · 토·일 09:00~01:00',
    phone: '+90 505 154 55 77',
    map: 'https://www.google.com/maps/search/?api=1&query=Sokak%20Lezzeti%20Tarihi%20Bal%C4%B1k%20D%C3%BCr%C3%BCmc%C3%BC%20Mehmet%20Usta&query_place_id=ChIJ-7Dxqd25yhQRbVCf5Uk2X_M',
    pos: [41.02499, 28.97814],
    photo: 'durum'
  },
  {
    id: 'gulluoglu', tab: '맛집', group: '카라쾨이',
    title: '카라쾨이 귈뤼올루',
    local: 'Karaköy Güllüoğlu',
    area: '카라쾨이', level: '보통',
    about: ['가지안테프 출신 집안이 1949년 카라쾨이에 연 것으로 알려진 바클라바 가게다.', '피스타치오 바클라바가 대표다.'],
    rating: 4.4,
    address: 'Kemankeş Karamustafa Paşa, Kemankeş Cd. No:67, 34425 Beyoğlu/İstanbul, Türkiye',
    hours: '월~토 07:00~01:00 · 일 08:00~01:00',
    phone: '+90 212 225 52 82',
    map: 'https://www.google.com/maps/search/?api=1&query=Karak%C3%B6y%20G%C3%BCll%C3%BCo%C4%9Flu%20-%20Nadir%20G%C3%BCll%C3%BC&query_place_id=ChIJ9XlKFOi5yhQR2Bo2XTkPPvA',
    pos: [41.02489, 28.98098],
    photo: 'baklava'
  },

  /* ---------- 음식: 요리 이름 카드. 지도를 달지 않는다. 정보 탭의 식사 · 길거리 간식 · 달콤한 것 · 마실 것에 모인다 ---------- */
  {
    id: 'cag', tab: '음식', group: '식사',
    title: '자 케밥', local: 'Cağ kebabı',
    about: ['양고기를 가로로 돌려 구운 뒤 얇게 잘라 작은 꼬치에 끼워 내는 에르주룸식 케밥이다.'],
    where: ['자 케밥 전문점'],
    memo: ['얇은 빵에 양파와 함께 싸서 먹는다.']
  },
  {
    id: 'durum', tab: '음식', group: '식사',
    title: '발륵 뒤륌', local: 'Balık dürüm',
    about: ['구운 생선과 채소를 얇은 빵에 말아 먹는 생선 랩이다.'],
    where: ['카라쾨이의 생선 랩 가게'],
    caution: ['생선 가시가 남아 있을 수 있으니 천천히 먹는다.']
  },
  {
    id: 'baklava', tab: '음식', group: '달콤한 것',
    title: '바클라바', local: 'Baklava',
    about: ['종이처럼 얇은 반죽을 여러 겹 쌓고 견과류를 넣어 구운 뒤 시럽을 부은 과자다.'],
    where: ['바클라바 전문점과 디저트 가게'],
    memo: ['아주 달아 한 조각부터 맛본다.']
  },

  /* ---------- 이동: 탭에는 안 나오고 일정 카드의 ＋ 줄과 검색에만 나온다. near로 위치만 빌려 쓰는 공항 · 역도 여기에 둔다 ---------- */
  {
    id: 'istcard', tab: '이동',
    title: '이스탄불카드', sub: '교통카드 · 1인 1장',
    about: ['충전해서 쓰는 교통카드다. 지하철 · 트램 · 버스 · 페리에 모두 쓴다.'],
    blocks: [
      { h: '사는 법', ol: ['공항역 자판기에서 카드를 산다.', '화면에서 충전할 금액을 고르고 돈을 넣는다.', '개찰구에 카드를 댄다.'] },
      { h: '비교', table: [['방법', '좋은 점'], ['교통카드', '탈 때마다 싸다'], ['터치 결제 카드', '따로 사지 않는다']] }
    ],
    caution: ['요금은 자주 바뀌므로 출발 전에 확인한다.']
  },
  {
    id: 'icn', tab: '이동', title: '인천공항',
    map: 'https://www.google.com/maps/search/?api=1&query=Incheon%20Airport%20Terminal%202&query_place_id=ChIJ7TZN-XaQezUR0UAqfjDR5eU',
    pos: [37.46889, 126.43336]
  },
  {
    id: 'ist', tab: '이동', title: '이스탄불공항',
    map: 'https://www.google.com/maps/search/?api=1&query=Istanbul%20Airport&query_place_id=ChIJqZW8Cvb_n0ARBuUkyCzgDDg',
    pos: [41.27615, 28.72873]
  },

  /* ---------- 정보 ---------- */
  {
    id: 'hotel', tab: '정보', group: '여행 정보',
    title: '페라 팰리스 호텔', local: 'Pera Palace Hotel', sub: '숙소 · 1박',
    rows: [['체크인', '15:00'], ['체크아웃', '12:00']],
    address: 'Meşrutiyet Caddesi, Evliya Çelebi, Tepebaşı Cd. No:52, 34430 Beyoğlu/İstanbul, Türkiye',
    phone: '+90 212 377 40 00',
    map: 'https://www.google.com/maps/search/?api=1&query=Pera%20Palace%20Hotel&query_place_id=ChIJS2R8TuC5yhQRw3LxYafNe3I',
    pos: [41.03104, 28.97348]
  },
  {
    id: 'flight', tab: '정보', group: '여행 정보',
    title: '비행기', sub: '인천 ↔ 이스탄불',
    blocks: [
      { ticket: '가는 편', date: '10.26', rows: [['13:40', '인천'], ['20:10', '이스탄불']], note: '현지 시각이다. 비행시간은 약 12시간 30분이다.' }
    ]
  },
  {
    id: 'words', tab: '정보', group: '여행 팁',
    title: '간단한 현지어',
    blocks: [{ table: [['말', '뜻'], ['Merhaba (메르하바)', '안녕하세요'], ['Teşekkürler (테셰퀴를레르)', '고맙습니다'], ['Hesap lütfen (헤삽 뤼트펜)', '계산해 주세요']] }]
  }
];
