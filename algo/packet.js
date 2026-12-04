'use strict';
const zlib = require('zlib');

const pb = require('./blueprotobuf');
const Long = require('long');
const pbjs = require('protobufjs/minimal');

function fixAsarPath(p) {
  if (p.includes('app.asar') && !p.includes('app.asar.unpacked')) {
    return p.replace('app.asar', 'app.asar.unpacked');
  }
  return p;
}
const Proto = require(fixAsarPath(`${__dirname}/../bin/proto`)).Proto;

const monsterNames = require('../tables/monster_names.json');

class BinaryReader {
    constructor(buffer, offset = 0) {
        this.buffer = buffer;
        this.offset = offset;
        this.length = this.buffer.length;
    }

    readUInt64() {
        const value = this.buffer.readBigUInt64BE(this.offset);
        this.offset += 8;
        return value;
    }

    peekUInt64() {
        return this.buffer.readBigUInt64BE(this.offset);
    }

    readUInt32() {
        const value = this.buffer.readUInt32BE(this.offset);
        this.offset += 4;
        return value;
    }

    peekUInt32() {
        return this.buffer.readUInt32BE(this.offset);
    }

    readInt32() {
        const value = this.buffer.readInt32BE(this.offset);
        this.offset += 4;
        return value;
    }

    readUInt32LE() {
        const value = this.buffer.readUInt32LE(this.offset);
        this.offset += 4;
        return value;
    }

    peekInt32() {
        return this.buffer.readInt32BE(this.offset);
    }

    readUInt16() {
        const value = this.buffer.readUInt16BE(this.offset);
        this.offset += 2;
        return value;
    }

    peekUInt16() {
        return this.buffer.readUInt16BE(this.offset);
    }

    readBytes(length) {
        const value = this.buffer.subarray(this.offset, this.offset + length);
        this.offset += length;
        return value;
    }

    peekBytes(length) {
        return this.buffer.subarray(this.offset, this.offset + length);
    }

    remaining() {
        return this.buffer.length - this.offset;
    }

    readRemaining() {
        const value = this.buffer.subarray(this.offset);
        this.offset = this.buffer.length;
        return value;
    }
}

const MessageType = {
    None: 0,
    Call: 1,
    Notify: 2,
    Return: 3,
    Echo: 4,
    FrameUp: 5,
    FrameDown: 6,
};

const NotifyMethod = {
    SyncNearEntities: 0x00000006,
    SyncContainerData: 0x00000015,
    SyncContainerDirtyData: 0x00000016,
    SyncServerTime: 0x0000002b,
    SyncNearDeltaInfo: 0x0000002d,
    SyncToMeDeltaInfo: 0x0000002e,
};

const AttrType = require('./attrType');
/*
const AttrType = {
    AttrName: 0x01,
    AttrId: 0x0a,
    AttrProfessionId: 0xdc,
    AttrFightPoint: 0x272e,
    AttrLevel: 0x2710,
    AttrRankLevel: 0x274c,
    AttrCri: 0x2b66,
    AttrLucky: 0x2b7a,
    AttrHp: 0x2c2e,
    AttrMaxHp: 0x2c38,
    SeasonLevel: 0x2756,
    SeasonStrength:  0x2CB0,
    AttrElementFlag: 0x646d6c,
    AttrReductionLevel: 0x64696d,
    AttrReduntionId: 0x6f6c65,
    AttrEnergyFlag: 0x543cd3c6,
};
*/

const ProfessionType = {
    雷影剑士: 1,
    冰魔导师: 2,
    涤罪恶火_战斧: 3,
    青岚骑士: 4,
    森语者: 5,
    雷霆一闪_手炮: 8,
    巨刃守护者: 9,
    暗灵祈舞_仪刀_仪仗: 10,
    神射手: 11,
    神盾骑士: 12,
    灵魂乐手: 13,
};

const EDamageSource = {
    EDamageSourceSkill: 0,
    EDamageSourceBullet: 1,
    EDamageSourceBuff: 2,
    EDamageSourceFall: 3,
    EDamageSourceFakeBullet: 4,
    EDamageSourceOther: 100,
};

const EDamageProperty = {
    General: 0,
    Fire: 1,
    Water: 2,
    Electricity: 3,
    Wood: 4,
    Wind: 5,
    Rock: 6,
    Light: 7,
    Dark: 8,
    Count: 9,
};

const getProfessionNameFromId = (professionId) => {
    switch (professionId) {
        case ProfessionType.雷影剑士:
            return '雷影剑士';
        case ProfessionType.冰魔导师:
            return '冰魔导师';
        case ProfessionType.涤罪恶火_战斧:
            return '涤罪恶火·战斧';
        case ProfessionType.青岚骑士:
            return '青岚骑士';
        case ProfessionType.森语者:
            return '森语者';
        case ProfessionType.雷霆一闪_手炮:
            return '雷霆一闪·手炮';
        case ProfessionType.巨刃守护者:
            return '巨刃守护者';
        case ProfessionType.暗灵祈舞_仪刀_仪仗:
            return '暗灵祈舞·仪刀/仪仗';
        case ProfessionType.神射手:
            return '神射手';
        case ProfessionType.神盾骑士:
            return '神盾骑士';
        case ProfessionType.灵魂乐手:
            return '灵魂乐手';
        default:
            return '';
    }
};

const getDamageElement = (damageProperty) => {
    switch (damageProperty) {
        case EDamageProperty.General:
            return '⚔️物';
        case EDamageProperty.Fire:
            return '🔥火';
        case EDamageProperty.Water:
            return '❄️冰';
        case EDamageProperty.Electricity:
            return '⚡雷';
        case EDamageProperty.Wood:
            return '🍀森';
        case EDamageProperty.Wind:
            return '💨风';
        case EDamageProperty.Rock:
            return '⛰️岩';
        case EDamageProperty.Light:
            return '🌟光';
        case EDamageProperty.Dark:
            return '🌑暗';
        case EDamageProperty.Count:
            return '❓？'; // 未知
        default:
            return '⚔️物';
    }
};

const getDamageSource = (damageSource) => {
    switch (damageSource) {
        case EDamageSource.EDamageSourceSkill:
            return 'Skill';
        case EDamageSource.EDamageSourceBullet:
            return 'Bullet';
        case EDamageSource.EDamageSourceBuff:
            return 'Buff';
        case EDamageSource.EDamageSourceFall:
            return 'Fall';
        case EDamageSource.EDamageSourceFakeBullet:
            return 'FBullet';
        case EDamageSource.EDamageSourceOther:
            return 'Other';
        default:
            return 'Unknown';
    }
};

const isUuidPlayer = (uuid) => {
    return (uuid.toBigInt() & 0xffffn) === 640n;
};

const isUuidMonster = (uuid) => {
    const low = uuid.toBigInt() & 0xffffn;
    return low === 64n || low === 32832n;
};

const doesStreamHaveIdentifier = (reader) => {
    if (reader.offset + 8 > reader.length) return false;
    let identifier = reader.readUInt32LE();
    reader.readInt32();
    if (identifier !== 0xfffffffe) return false;
    if (reader.offset + 8 > reader.length) return false;
    identifier = reader.readInt32();
    reader.readInt32();
    //if (identifier !== 0xfffffffd) return false;
    return true;
};

const streamReadString = (reader) => {
    const length = reader.readUInt32LE();
    reader.readInt32();
    const buffer = reader.readBytes(length);
    reader.readInt32();
    return buffer.toString();
};

let currentUserUuid = Long.ZERO;

class PacketProcessor {
    static CustomShim = undefined;

    constructor({ logger, userDataManager }) {
        this.logger = logger;
        this.userDataManager = userDataManager;
        this.buffWhitelist = undefined;
    }

    _decompressPayload(buffer) {
        if (!zlib.zstdDecompressSync) {
            this.logger.warn('zstdDecompressSync is not available! Please check your Node.js version!');
            return;
        }
        return zlib.zstdDecompressSync(buffer);
    }

    _processBuffInfos(aoiSyncDelta, targetUuid) {
      if (!aoiSyncDelta) return;
      const now = Date.now();

      const process = (b, logicEffectType, type) => {
        const extraData = {
          'patternName' : b.PatternName,
          'type' : type,
          'buffUuid' : b.BuffUuid,
          'logicEffectType' : logicEffectType,
          'count' : b.Count,
          'level' : b.Level,
          'localTimestamp' : now,
          'createTime' : b.CreateTime,
          'changeCreateTime' : b.ChangeCreateTime,
          'fireUuid' : Long.fromNumber(b.FireUuid).shiftRight(16),
        };

        if (PacketProcessor.CustomShim.newBuffEvent) {
          PacketProcessor.CustomShim.newBuffEvent(now, b.TargetId, b.BaseId, b.Layer, b.CreateTime, b.Duration, extraData);
        }
      };

      if (aoiSyncDelta.BuffEffect && aoiSyncDelta.BuffEffect.BuffEffects.length) {
        for (const be of aoiSyncDelta.BuffEffect.BuffEffects) {
          if (be.BuffEffectAddBuffs && be.BuffEffectAddBuffs.length) {
            for (const b of be.BuffEffectAddBuffs) {
              process(b, 'BuffEffectAddBuffs', be.Type);
            }
          }
          if (be.BuffEffectBuffChanges && be.BuffEffectBuffChanges.length) {
            for (const b of be.BuffEffectBuffChanges) {
              process(b, 'BuffEffectBuffChanges', be.Type);
            }
          }
        }
      }
    }

    _processAoiSyncDelta(aoiSyncDelta) {
        if (!aoiSyncDelta) return;

        let targetUuid = Long.fromNumber(aoiSyncDelta.Uuid);
        if (!targetUuid) return;
        const tgtUuid = targetUuid.toString();
        const isTargetPlayer = isUuidPlayer(targetUuid);
        const isTargetMonster = isUuidMonster(targetUuid);
        targetUuid = targetUuid.shiftRight(16);

        const attrCollection = aoiSyncDelta.Attrs;
        if (attrCollection && attrCollection.Attrs) {
            if (isTargetPlayer) {
                this._processPlayerAttrs(targetUuid.toNumber(), attrCollection.Attrs);
            } else if (isTargetMonster) {
                this._processEnemyAttrs(tgtUuid, targetUuid.toNumber(), attrCollection.Attrs);
            }
        }

        this._processBuffInfos(aoiSyncDelta, targetUuid);

        const skillEffect = aoiSyncDelta.SkillEffects;

        if (!skillEffect) return;

        if (!skillEffect.Damages) return;
        for (const syncDamageInfo of skillEffect.Damages) {
            const skillId = syncDamageInfo.OwnerId;
            if (!skillId) continue;

            let attackerUuid = syncDamageInfo.TopSummonerId || syncDamageInfo.AttackerUuid;
            if (!attackerUuid) continue;
            attackerUuid = Long.fromNumber(attackerUuid);
            const atkUuid = attackerUuid.toString();
            const isAttackerPlayer = isUuidPlayer(attackerUuid);
            attackerUuid = attackerUuid.shiftRight(16);

            const value = Number(syncDamageInfo.Value);
            const luckyValue = Number(syncDamageInfo.LuckyValue);
            const damage = value ? value : luckyValue;
            if (damage == 0) continue;

            // syncDamageInfo.IsCrit doesn't seem to be set by server, use typeFlag instead
            // const isCrit = syncDamageInfo.IsCrit !== null ? syncDamageInfo.IsCrit : false;

            // TODO: from testing, first bit is set when there's crit, 3rd bit for lucky, require more testing here
            const isCrit = syncDamageInfo.TypeFlag != null ? (syncDamageInfo.TypeFlag & 1) === 1 : false;
            const isCauseLucky = syncDamageInfo.TypeFlag != null ? (syncDamageInfo.TypeFlag & 0b100) === 0b100 : false;

            const isMiss = syncDamageInfo.IsMiss != null ? syncDamageInfo.IsMiss : false;
            const isHeal = syncDamageInfo.Type === pb.EDamageType.Heal;
            const isDead = syncDamageInfo.IsDead != null ? syncDamageInfo.IsDead : false;
            const isLucky = !!luckyValue;
            const hpLessenValue = syncDamageInfo.HpLessenValue != null ? syncDamageInfo.HpLessenValue : Long.ZERO;
            const damageElement = getDamageElement(syncDamageInfo.Property);
            const damageSource = syncDamageInfo.DamageSource ?? 0;

            let customShimDamage = 0;
            let customShimHeal = 0;
            if (isTargetPlayer) {
                //玩家目标
                if (isHeal) {
                    customShimHeal = damage;
                } else {
                    //玩家受到伤害
                    customShimDamage = damage;
                }
                if (isDead) {
                    this.userDataManager.setAttrKV(targetUuid.toNumber(), 'hp', 0);
                }
            } else {
                //非玩家目标
                if (isHeal) {
                    //非玩家被治疗
                } else {
                    //非玩家受到伤害
                    if (isAttackerPlayer) {
                        customShimDamage = damage;
                    }
                }
                if (isDead) {
                    this.userDataManager.enemyCache.hp.set(tgtUuid, 0);
                }
            }

            let extra = [];
            if (isCrit) extra.push('Crit');
            if (isLucky) extra.push('Lucky');
            if (isCauseLucky) extra.push('CauseLucky');
            if (extra.length === 0) extra = ['Normal'];

            const actionType = isHeal ? 'HEAL' : 'DMG';

            let infoStr = `SRC: `;
            if (isAttackerPlayer) {
                const attacker = this.userDataManager.getUser(attackerUuid.toNumber());
                if (attacker.name) {
                    const professionName = attacker.subProfession != '' ? attacker.subProfession : attacker.profession;
                    infoStr += attacker.name;
                }
                infoStr += `#${attackerUuid.toString()}(player)`;
            } else {
                if (this.userDataManager.enemyCache.name.has(atkUuid)) {
                    infoStr += this.userDataManager.enemyCache.name.get(atkUuid);
                }
                infoStr += `#${attackerUuid.toString()}(enemy)`;
            }

            let targetName = '';
            if (isTargetPlayer) {
                const target = this.userDataManager.getUser(targetUuid.toNumber());
                if (target.name) {
                    targetName += target.name;
                }
                targetName += `#${targetUuid.toString()}(player)`;
            } else {
                if (this.userDataManager.enemyCache.name.has(tgtUuid)) {
                    targetName += this.userDataManager.enemyCache.name.get(tgtUuid);
                }
                targetName += `#${targetUuid.toString()}(enemy)`;
            }
            infoStr += ` TGT: ${targetName}`;

            const dmgLogArr = [
                `[${actionType}]`,
                `DS: ${getDamageSource(damageSource)}`,
                infoStr,
                `ID: ${skillId}`,
                `VAL: ${damage}`,
                `HPLSN: ${hpLessenValue}`,
                `ELEM: ${damageElement.slice(-1)}`,
                `EXT: ${extra.join('|')}`,
            ];
            const dmgLog = dmgLogArr.join(' ');
            // this.logger.info(dmgLog);
            this.userDataManager.addLog(dmgLog);


            if (customShimDamage > 0 || customShimHeal > 0) {
                const attacker = this.userDataManager.getUser(attackerUuid.toNumber());
                const professionName = attacker.subProfession != '' ? attacker.subProfession : attacker.profession;
                const characterInfo = {
                    'actorName'   : `${attacker.name}`,
                    'classId'     : `${professionName}`,
                    'gearScore'   : attacker.fightPoint,
                    'seasonLevel' : attacker.attr.season_level,
                    'seasonStrength' : attacker.attr.season_strength,
                };
                if (PacketProcessor.CustomShim.newDamageEvent) {
                    PacketProcessor.CustomShim.newDamageEvent(Date.now(), attackerUuid.toString(), characterInfo, targetName, isAttackerPlayer, customShimDamage, customShimHeal, skillId, isCrit, isLucky);
                }
            }
            if (isTargetPlayer && isDead) {
                if (PacketProcessor.CustomShim.deadEvent) {
                    PacketProcessor.CustomShim.deadEvent(Date.now(), targetUuid.toString());
                }
            }
        }
    }

    _processSyncNearDeltaInfo(syncNearDeltaInfo) {
        if (!syncNearDeltaInfo.DeltaInfos) return;
        for (const aoiSyncDelta of syncNearDeltaInfo.DeltaInfos) {
            this._processAoiSyncDelta(aoiSyncDelta);
        }
    }

    _processSyncToMeDeltaInfo(syncToMeDeltaInfo) {
        const aoiSyncToMeDelta = syncToMeDeltaInfo.DeltaInfo;

        const uuid = Long.fromNumber(aoiSyncToMeDelta.Uuid);
        if (uuid && !currentUserUuid.eq(uuid)) {
            currentUserUuid = uuid;
            this.logger.info('Got player UUID! UUID: ' + currentUserUuid + ' UID: ' + currentUserUuid.shiftRight(16));
            if (PacketProcessor.CustomShim.currentUserUuidHook) {
                PacketProcessor.CustomShim.currentUserUuidHook(currentUserUuid);
            }
        }

        const aoiSyncDelta = aoiSyncToMeDelta.BaseDelta;
        if (!aoiSyncDelta) return;

        this._processAoiSyncDelta(aoiSyncDelta);
    }

    _processSyncContainerData(syncContainerData) {
        if (!syncContainerData.VData) return;
        const vData = syncContainerData.VData;

        if (!vData.CharId) return;
        const playerUid = Number(vData.CharId);

        if (vData.RoleLevel && vData.RoleLevel.Level) this.userDataManager.setAttrKV(playerUid, 'level', vData.RoleLevel.Level);

        if (vData.Attr && vData.Attr.CurHp) this.userDataManager.setAttrKV(playerUid, 'hp', Number(vData.Attr.CurHp));

        if (vData.Attr && vData.Attr.MaxHp) this.userDataManager.setAttrKV(playerUid, 'max_hp', Number(vData.Attr.MaxHp));

        if (!vData.CharBase) return;
        const charBase = vData.CharBase;

        if (charBase.Name) this.userDataManager.setName(playerUid, charBase.Name);

        if (charBase.FightPoint) this.userDataManager.setFightPoint(playerUid, charBase.FightPoint);

        if (!vData.ProfessionList) return;
        const professionList = vData.ProfessionList;
        if (professionList.CurProfessionId)
            this.userDataManager.setProfession(playerUid, getProfessionNameFromId(professionList.CurProfessionId));
    }

    _processSyncContainerDirtyData(syncContainerDirtyData) {
        if (currentUserUuid.isZero()) return;

        if (!syncContainerDirtyData.VData || !syncContainerDirtyData.VData.Buffer) return;
        this.logger.debug(syncContainerDirtyData.VData.Buffer.toString('hex'));
        const messageReader = new BinaryReader(Buffer.from(syncContainerDirtyData.VData.Buffer));

        if (!doesStreamHaveIdentifier(messageReader)) return;

        let fieldIndex = messageReader.readUInt32LE();
        messageReader.readInt32();
        switch (fieldIndex) {
            case 2: // CharBase
                if (!doesStreamHaveIdentifier(messageReader)) break;

                fieldIndex = messageReader.readUInt32LE();
                messageReader.readInt32();
                switch (fieldIndex) {
                    case 5: // Name
                        const playerName = streamReadString(messageReader);
                        if (!playerName || playerName === '') break;
                        this.userDataManager.setName(currentUserUuid.shiftRight(16).toNumber(), playerName);
                        break;
                    case 35: // FightPoint
                        const fightPoint = messageReader.readUInt32LE();
                        messageReader.readInt32();
                        this.userDataManager.setFightPoint(currentUserUuid.shiftRight(16).toNumber(), fightPoint);
                        break;
                    default:
                        // unhandle
                        break;
                }
                break;
            case 16: // UserFightAttr
                if (!doesStreamHaveIdentifier(messageReader)) break;

                fieldIndex = messageReader.readUInt32LE();
                messageReader.readInt32();
                switch (fieldIndex) {
                    case 1: // CurHp
                        const curHp = messageReader.readUInt32LE();
                        this.userDataManager.setAttrKV(currentUserUuid.shiftRight(16).toNumber(), 'hp', curHp);
                        break;
                    case 2: // MaxHp
                        const maxHp = messageReader.readUInt32LE();
                        this.userDataManager.setAttrKV(currentUserUuid.shiftRight(16).toNumber(), 'max_hp', maxHp);
                        break;
                    default:
                        // unhandle
                        break;
                }
                break;
            case 61: // ProfessionList
                if (!doesStreamHaveIdentifier(messageReader)) break;

                fieldIndex = messageReader.readUInt32LE();
                messageReader.readInt32();
                switch (fieldIndex) {
                    case 1: // CurProfessionId
                        const curProfessionId = messageReader.readUInt32LE();
                        messageReader.readInt32();
                        if (curProfessionId)
                            this.userDataManager.setProfession(currentUserUuid.shiftRight(16).toNumber(), getProfessionNameFromId(curProfessionId));
                        break;
                    default:
                        // unhandle
                        break;
                }
                break;
            default:
                // unhandle
                break;
        }

        // this.logger.debug(syncContainerDirtyData.VData.Buffer.toString('hex'));
    }

    _processPlayerAttrs(playerUid, attrs) {
        for (const attr of attrs) {
            if (!attr.Id || !attr.HasRawData) continue;
            const reader = pbjs.Reader.create(attr.RawData);

          if (currentUserUuid && currentUserUuid.shiftRight(16).toNumber() == playerUid) {
            const reader2 = pbjs.Reader.create(attr.RawData);
            let val = 0;
            let attrName = undefined;
            switch (attr.Id) {
                case AttrType.AttrCrit:
                    val = reader2.int32();
                    attrName = 'Crit';
                    break;
                case AttrType.AttrLuckyStrikeProb:
                    val = reader2.int32();
                    attrName = 'Luck';
                    break;
                case AttrType.AttrHastePct:
                    val = reader2.int32();
                    attrName = 'Haste';
                    break;
                case AttrType.AttrMasteryPct:
                    val = reader2.int32();
                    attrName = 'Mastery';
                    break;
                case AttrType.AttrVersatilityPct:
                    val = reader2.int32();
                    attrName = 'Versatility';
                    break;
                case AttrType.AttrAttack:
                    val = reader2.int32();
                    attrName = 'Attack';
                    break;
                case AttrType.AttrMAttack:
                    val = reader2.int32();
                    attrName = 'MAttack';
                    break;
                case AttrType.AttrAttackSpeedPCT:
                    val = reader2.int32();
                    attrName = 'AttackSpeed';
                    break;
                case AttrType.AttrCastSpeedPCT:
                    val = reader2.int32();
                    attrName = 'CastSpeed';
                    break;
                case AttrType.AttrCritDamage:
                    val = reader2.int32();
                    attrName = 'CritDamage';
                    break;
                case AttrType.AttrLuckDamInc:
                    val = reader2.int32();
                    attrName = 'LuckDamage';
                    break;
                case AttrType.AttrStrength:
                    val = reader2.int32();
                    attrName = 'Str';
                    break;
                case AttrType.AttrIntelligence:
                    val = reader2.int32();
                    attrName = 'Int';
                    break;
                case AttrType.AttrDexterity:
                    val = reader2.int32();
                    attrName = 'Dex';
                    break;
                case AttrType.AttrElementAtk:
                    val = reader2.int32();
                    attrName = 'ElementAttack';
                    break;
                case AttrType.AttrBlockPct:
                    val = reader2.int32();
                    attrName = 'Block';
                    break;

                case AttrType.AttrPos:
                    val = JSON.parse(Proto.vec3([...attr.RawData]));
                    attrName = 'selfPos';
                    break;

                // for debugging
                case AttrType.AttrDir:
                case AttrType.AttrTargetDir:
                case AttrType.AttrMoveType:
                case AttrType.AttrTargetPos:
                case AttrType.AttrSummonerPos:
                    // don't do anything for these attrs
                    break;

                default:
                    // console.log(`[${Date.now()}] unk attrId: ${attr.Id}`);
                    // val = reader2.int32();
                    // console.log(`${val}`);
                    break;
            }

            if (attrName && PacketProcessor.CustomShim.newEntityAttribute) {
                PacketProcessor.CustomShim.newEntityAttribute(Date.now(), playerUid.toString(), attrName, val);
            }
          }

            switch (attr.Id) {
                case AttrType.AttrName:
                    const playerName = reader.string();
                    this.userDataManager.setName(playerUid, playerName);
                    break;
                case AttrType.AttrProfessionId:
                    const professionId = reader.int32();
                    const professionName = getProfessionNameFromId(professionId);
                    this.userDataManager.setProfession(playerUid, professionName);
                    break;
                case AttrType.AttrFightPoint:
                    const playerFightPoint = reader.int32();
                    this.userDataManager.setFightPoint(playerUid, playerFightPoint);
                    break;
                case AttrType.AttrLevel:
                    const playerLevel = reader.int32();
                    this.userDataManager.setAttrKV(playerUid, 'level', playerLevel);
                    break;
                case AttrType.AttrRankLevel:
                    const playerRankLevel = reader.int32();
                    this.userDataManager.setAttrKV(playerUid, 'rank_level', playerRankLevel);
                    break;
                case AttrType.AttrCri:
                    const playerCri = reader.int32();
                    this.userDataManager.setAttrKV(playerUid, 'cri', playerCri);
                    break;
                case AttrType.AttrLucky:
                    const playerLucky = reader.int32();
                    this.userDataManager.setAttrKV(playerUid, 'lucky', playerLucky);
                    break;
                case AttrType.AttrHp:
                    const playerHp = reader.int32();
                    this.userDataManager.setAttrKV(playerUid, 'hp', playerHp);
                    break;
                case AttrType.AttrMaxHp:
                    const playerMaxHp = reader.int32();
                    this.userDataManager.setAttrKV(playerUid, 'max_hp', playerMaxHp);
                    break;
                case AttrType.SeasonLevel:
                    const seasonLevel = reader.int32();
                    this.userDataManager.setAttrKV(playerUid, 'season_level', seasonLevel);
                    break;
                case AttrType.SeasonStrength:
                    const seasonStrength = reader.int32();
                    this.userDataManager.setAttrKV(playerUid, 'season_strength', seasonStrength);
                    break;
                case AttrType.AttrElementFlag:
                    const playerElementFlag = reader.int32();
                    this.userDataManager.setAttrKV(playerUid, 'element_flag', playerElementFlag);
                    break;
                case AttrType.AttrEnergyFlag:
                    const playerEnergyFlag = reader.int32();
                    this.userDataManager.setAttrKV(playerUid, 'energy_flag', playerEnergyFlag);
                    break;
                case AttrType.AttrReductionLevel:
                    const playerReductionLevel = reader.int32();
                    this.userDataManager.setAttrKV(playerUid, 'reduction_level', playerReductionLevel);
                    break;
                default:
                    // this.logger.debug(`Found unknown attrId ${attr.Id} for ${playerUid} ${attr.RawData.toString('base64')}`);
                    break;
            }
        }
    }

    _processEnemyAttrs(enemyUuid, enemyUid, attrs) {
        for (const attr of attrs) {
            if (!attr.Id || !attr.HasRawData) continue;
            const reader = pbjs.Reader.create(attr.RawData);
            this.logger.debug(`Found attrId ${attr.Id} for ${enemyUuid} E${enemyUid} ${attr.RawData.toString('base64')}`);
            switch (attr.Id) {
                case AttrType.AttrName:
                    const enemyName = reader.string();
                    this.userDataManager.enemyCache.name.set(enemyUuid, enemyName);
                    this.logger.info(`Found monster name ${enemyName} for id ${enemyUid} uuid ${enemyUuid}`);
                    break;
                case AttrType.AttrId:
                    const attrId = reader.int32();
                    const name = monsterNames[attrId];
                    if (name) {
                        this.logger.info(`Found moster name ${name} for id ${enemyUid} uuid ${enemyUuid}`);
                        this.userDataManager.enemyCache.name.set(enemyUuid, name);
                    }
                    break;
                case AttrType.AttrHp:
                    const enemyHp = reader.int32();
                    this.userDataManager.enemyCache.hp.set(enemyUuid, enemyHp);
                    break;
                case AttrType.AttrMaxHp:
                    const enemyMaxHp = reader.int32();
                    this.userDataManager.enemyCache.maxHp.set(enemyUuid, enemyMaxHp);
                    break;
                case AttrType.AttrPos:
                    const v = JSON.parse(Proto.vec3([...attr.RawData]));
                    if (PacketProcessor.CustomShim.newEntityAttribute) {
                        PacketProcessor.CustomShim.newEntityAttribute(Date.now(), enemyUid, 'Pos', v);
                    }
                    break;
                default:
                    // this.logger.debug(`Found unknown attrId ${attr.Id} for E${enemyUid} ${attr.RawData.toString('base64')}`);
                    break;
            }
        }
    }

    _processSyncNearEntities(syncNearEntities) {
        if (syncNearEntities.Disappear) {
            for (const entity of syncNearEntities.Disappear) {
                const entityUuid = Long.fromNumber(entity.Uuid);
                if (entityUuid && isUuidMonster(entityUuid)) {
                    const entityUid = entityUuid.shiftRight(16).toNumber();
                    if (entity.Type == pb.EDisappearType.EDisappearDead) {
                        this.userDataManager.enemyCache.hp.set(entityUuid, 0);
                    }
                }
            }
        }
        if (!syncNearEntities.Appear) return;
        for (const entity of syncNearEntities.Appear) {
            const entityUuid = Long.fromNumber(entity.Uuid);
            if (!entityUuid) continue;
            const entityUid = entityUuid.shiftRight(16).toNumber();
            const attrCollection = entity.Attrs;

            if (attrCollection && attrCollection.Attrs) {
                switch (entity.EntType) {
                    case pb.EEntityType.EntMonster:
                        this._processEnemyAttrs(entityUuid.toString(), entityUid, attrCollection.Attrs);
                        break;
                    case pb.EEntityType.EntChar:
                        this._processPlayerAttrs(entityUid, attrCollection.Attrs);
                        break;
                    default:
                        // this.logger.debug('Get AttrCollection for Unknown EntType' + entity.EntType);
                        break;
                }
            }
        }
    }

    _processNotifyMsg(reader, isZstdCompressed) {
        const serviceUuid = reader.readUInt64();
        const stubId = reader.readUInt32();
        const methodId = reader.readUInt32();

        if (serviceUuid !== 0x0000000063335342n) {
            this.logger.debug(`Skipping NotifyMsg with serviceId ${serviceUuid}`);
            return;
        }

        let msgPayload = reader.readRemaining();
        if (isZstdCompressed) {
            msgPayload = this._decompressPayload(msgPayload);
        }

        let obj = undefined;
        switch (methodId) {
            case NotifyMethod.SyncNearEntities:
                obj = JSON.parse(Proto.syncNearEntities([...msgPayload]));
                this._processSyncNearEntities(obj);
                break;
            case NotifyMethod.SyncContainerData:
                obj = JSON.parse(Proto.syncContainerData([...msgPayload]));
                this._processSyncContainerData(obj);
                break;
            case NotifyMethod.SyncContainerDirtyData:
                obj = JSON.parse(Proto.syncContainerDirtyData([...msgPayload]));
                this._processSyncContainerDirtyData(obj);
                break;
            case NotifyMethod.SyncToMeDeltaInfo:
                obj = JSON.parse(Proto.syncToMeDeltaInfo([...msgPayload]));
                this._processSyncToMeDeltaInfo(obj);
                break;
            case NotifyMethod.SyncNearDeltaInfo:
                obj = JSON.parse(Proto.syncNearDeltaInfo([...msgPayload]));
                this._processSyncNearDeltaInfo(obj);
                break;
            case NotifyMethod.SyncServerTime:
                obj = JSON.parse(Proto.syncServerTime([...msgPayload]));
                this._processSyncServerTime(obj);
                break;
            default:
                this.logger.debug(`Skipping NotifyMsg with methodId ${methodId}`);
                break;
        }
        return;
    }

    _processSyncServerTime(syncServerTime) {
        if (syncServerTime.ClientMilliseconds && syncServerTime.ServerMilliseconds) {
            PacketProcessor.CustomShim.timeSyncEvent(syncServerTime);
        }
    }

    _processReturnMsg(reader, isZstdCompressed) {
        this.logger.debug(`Unimplemented processing return`);
    }

    processPacket(packets) {
        if (this.buffWhitelist == undefined && PacketProcessor.CustomShim.getBuffWhitelist) {
            this.buffWhitelist = PacketProcessor.CustomShim.getBuffWhitelist();
            if (this.buffWhitelist != undefined) {
                Proto.setBuffWhitelist(this.buffWhitelist);
            }
        }

        try {
            const packetsReader = new BinaryReader(packets);

            do {
                let packetSize = packetsReader.peekUInt32();
                if (packetSize < 6) {
                    this.logger.debug(`Received invalid packet`);
                    return;
                }

                const packetReader = new BinaryReader(packetsReader.readBytes(packetSize));
                packetSize = packetReader.readUInt32(); // to advance
                const packetType = packetReader.readUInt16();
                const isZstdCompressed = packetType & 0x8000;
                const msgTypeId = packetType & 0x7fff;

                switch (msgTypeId) {
                    case MessageType.Notify:
                        this._processNotifyMsg(packetReader, isZstdCompressed);
                        break;
                    case MessageType.Return:
                        this._processReturnMsg(packetReader, isZstdCompressed);
                        break;
                    case MessageType.FrameDown:
                        const serverSequenceId = packetReader.readUInt32();
                        if (packetReader.remaining() == 0) break;

                        let nestedPacket = packetReader.readRemaining();

                        if (isZstdCompressed) {
                            nestedPacket = this._decompressPayload(nestedPacket);
                        }

                        // this.logger.debug("Processing FrameDown packet.");
                        this.processPacket(nestedPacket);
                        break;
                    default:
                        // this.logger.debug(`Ignore packet with message type ${msgTypeId}.`);
                        break;
                }
            } while (packetsReader.remaining() > 0);
        } catch (e) {
            // this.logger.error(`Fail while parsing data for player ${currentUserUuid.shiftRight(16)}.\nErr: ${e}`);
            console.error(`Fail while parsing data for player ${currentUserUuid.shiftRight(16)}.\n`, e);
        }
    }
}

module.exports = PacketProcessor;
