/* AZ-5: таблицы спавна лута, баланса предметов и расчёта очков */
window.AZ5_DATA = window.AZ5_DATA || {};
window.AZ5_DATA.LOOT = {
  rareStoreChance: 0.12,
  goldCoinBonusChance: 0.18,
  goldCoinFloorChance1: 0.35,
  goldCoinFloorChance2: 0.15,
  goldCoinScore: 5000,
  extraArmorChance: 0.50,
  powerFlashlightChance: 0.55,
  lczMedChance: 0.65,
  lczExtraAmmoChance: 0.60,
  score: {
    evacLift: 15000,
    evacAlpha: 32000,
    killBase: 250,
    killBonusSciEng: 250,
    killBonusGuard: 1000,
    killBonusEps: 2500,
    lootItem: 25,
    note: 125,
    multDeadHand: 1.25,
    multPacifist: 1.55,
    ptsPerCoin: 250
  },
  getPools: function(ROOM){
    return {
      guaranteedL3: [ROOM.SERVER, ROOM.ELEC_LAB, ROOM.ARMORY, ROOM.ALPHA],
      mainLoot: [ROOM.CHECK, ROOM.LAB, ROOM.SERVER, ROOM.STORE, ROOM.ARMORY, ROOM.MED, ROOM.TECH, ROOM.POWER, ROOM.ARCHIVE, ROOM.LOADING, ROOM.STAFF_ARCHIVE, ROOM.WORKSHOP],
      mainMed: [ROOM.MED, ROOM.STAFF, ROOM.REST, ROOM.ARCHIVE, ROOM.STAFF_ARCHIVE, ROOM.LCZ_MED, ROOM.LCZ_REST_D],
      adr: [ROOM.MED, ROOM.STAFF, ROOM.ARMORY, ROOM.LCZ_MED],
      lczMed: [ROOM.LCZ_MED, ROOM.LCZ_MED, ROOM.LCZ_REST_D, ROOM.LCZ_CANTEEN],
      lczAmmo: [ROOM.LCZ_SEC_A, ROOM.LCZ_SEC_B, ROOM.LCZ_UTIL, ROOM.LCZ_SUPPLY],
      extraArmor: [
        [ROOM.LCZ_SEC_A, ROOM.LCZ_SEC_B],
        [ROOM.LCZ_UTIL, ROOM.LCZ_LOCKER],
        [ROOM.KPP_A_BOOTH, ROOM.KPP_B_BOOTH]
      ],
      flashlight: [ROOM.LCZ_UTIL, ROOM.LCZ_SUPPLY, ROOM.LCZ_ELEC],
      coin: [ROOM.LCZ_ARCHIVE, ROOM.LCZ_SERVER, ROOM.LCZ_BRIEF, ROOM.LCZ_REST_D, ROOM.ARCHIVE, ROOM.SERVER, ROOM.STAFF_ARCHIVE]
    };
  }
};
