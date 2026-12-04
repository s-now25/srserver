using Google.Protobuf;
using Zproto;
using System.Text.Json;
using Newtonsoft.Json.Linq;

namespace Microsoft.JavaScript.NodeApi.ProtoWrapper;

public class BuffCacheEntry
{
	public int BaseId { get; set; }
	public long FireUuid { get; set; }
	public long CreateTime { get; set; }
	public int Duration { get; set; }
	public long ExpireTime { get; set; }

	public BuffCacheEntry(int bas, long fir, long cre, int dur)
	{
		BaseId = bas;
		FireUuid = fir;
		CreateTime = cre;
		Duration = dur;
		ExpireTime = CreateTime + Duration;
	}

	public void UpdateEntry(long TriggerTime, int dur)
	{
		Duration = dur;
		ExpireTime = TriggerTime + Duration;
	}

	public static void CleanupExpireEntries(ref Dictionary<string, BuffCacheEntry> buffCache, long now)
	{
		List<string> keysToRemove = new List<string>();
		long bufferMs = 500;
		foreach (string i in buffCache.Keys)
		{
			if (now > buffCache[i].ExpireTime + bufferMs)
			{
				keysToRemove.Add(i);
			}
		}
		foreach (string i in keysToRemove)
		{
			buffCache.Remove(i);
		}
	}
}

public static class ProtoInternal
{
	public static Dictionary<string, BuffCacheEntry>? BuffCache;
	public static Dictionary<string, BuffCacheEntry>? BuffCache_Pattern;
	public static int[]? BuffWhitelist;

	public static void EnsureBuffCache()
	{
		if (BuffCache == null)
			BuffCache = new Dictionary<string, BuffCacheEntry>();
		if (BuffCache_Pattern == null)
			BuffCache_Pattern = new Dictionary<string, BuffCacheEntry>();
	}

	public static void CleanupBuffCache(long? now)
	{
		if (now > 0)
			BuffCacheEntry.CleanupExpireEntries(ref BuffCache, (long)now);
	}

	public static void CleanupBuffCache_Pattern(long? now)
	{
		if (now > 0)
			BuffCacheEntry.CleanupExpireEntries(ref BuffCache_Pattern, (long)now);
	}

	public static bool IsUuidPlayer(long uuid)
	{
		return (uuid & 0xFFFFL) == 640L;
	}

	public static bool IsUuidMonster(long uuid)
	{
		long low = uuid & 0xFFFFL;
		return low == 64L || low == 32832L;
	}

	public static List<JObject> ProcessBuff(Zproto.WorldNtf.Types.AoiSyncDelta delta, out long? now)
	{
		var outList = new List<JObject>();

		var targetId = (delta.Uuid >> 16).ToString();

		if (delta.BuffEffect != null && delta.BuffEffect.BuffEffects.Count > 0)
		{
			var BuffEffectAddBuffs = new JArray();
			var BuffEffectBuffChanges = new JArray();
			long? localNow = null;
			foreach (var buffEffect in delta.BuffEffect.BuffEffects)
			{
				var dict = new JObject();
				if (buffEffect.LogicEffect != null && buffEffect.LogicEffect.Count > 0)
				{
					var buffUuidStr = buffEffect.BuffUuid.ToString();
					foreach (var logicEffect in buffEffect.LogicEffect)
					{
						var reader = new Google.Protobuf.CodedInputStream(logicEffect.RawData.ToByteArray());
						var buffCacheKey = targetId.ToString() + ":" + buffUuidStr;
						if (logicEffect.EffectType == EBuffEffectLogicPbType.BuffEffectAddBuff)
						{
							var buffInfo = BuffInfo.Parser.ParseFrom(reader);
							if (BuffWhitelist != null && !BuffWhitelist.Contains(buffInfo.BaseId))
								continue;

							var jobj = JObject.Parse(JsonSerializer.Serialize(buffInfo));
							jobj["TargetId"] = targetId;
							BuffEffectAddBuffs.Add(jobj);
							if (buffInfo.Duration > 0)
							{
								BuffCache[buffCacheKey] = new BuffCacheEntry(buffInfo.BaseId, buffInfo.FireUuid,
								                                             buffInfo.CreateTime, buffInfo.Duration);
							}

							if (localNow == null)
								localNow = buffInfo.CreateTime;
						}
						else if (logicEffect.EffectType == EBuffEffectLogicPbType.BuffEffectBuffChange)
						{
							var changeInfo = BuffChange.Parser.ParseFrom(reader);

							if (BuffCache.ContainsKey(buffCacheKey))
							{
								BuffCache[buffCacheKey].UpdateEntry(changeInfo.CreateTime, (int)changeInfo.Duration);

								var jobj = JObject.Parse(JsonSerializer.Serialize(changeInfo));
								jobj["BuffUuid"] = buffEffect.BuffUuid;
								jobj["TargetId"] = targetId;
								var refBuff = BuffCache[buffCacheKey];
								jobj["BaseId"] = refBuff.BaseId;
								jobj["FireUuid"] = refBuff.FireUuid;
								jobj["ChangeCreateTime"] = jobj["CreateTime"];
								jobj["OrigCreateTime"] = refBuff.CreateTime;
								jobj["CreateTime"] = refBuff.CreateTime;
								BuffEffectBuffChanges.Add(jobj);
							}
							if (localNow == null)
								localNow = changeInfo.CreateTime;
						}
						else if (logicEffect.EffectType == EBuffEffectLogicPbType.BuffEffectEnergyDisplay)
						{
							// var hexStr = HexDump.Utils.HexDump(logicEffect.RawData.ToByteArray());
							// System.Console.WriteLine("EnergyDisplay:\n{0}\n", hexStr);
						}
						/*
						else
						{
						    System.Console.WriteLine("target: {0} -- BuffUuid: {1} -- Logic: {2}", targetId.ToString(),
						buffEffect.BuffUuid.ToString(), logicEffect.EffectType.ToString());
						}
						*/
					}
				}
				dict["Type"] = buffEffect.Type.ToString(); // of type EBuffEventType
				dict["BuffEffectAddBuffs"] = BuffEffectAddBuffs;
				dict["BuffEffectBuffChanges"] = BuffEffectBuffChanges;
				outList.Add(dict);
			}
			now = localNow;
			return outList;
		}
		now = null;
		return null;
	}
}

[JSExport]
public static class Proto
{
	public static void setBuffWhitelist(int[] whitelist)
	{
		ProtoInternal.BuffWhitelist = whitelist;
	}

	public static string syncContainerData(byte[] payload)
	{
		var obj = Zproto.WorldNtf.Types.SyncContainerData.Parser.ParseFrom(payload);
		return JsonSerializer.Serialize(obj);
	}

	public static string syncToMeDeltaInfo(byte[] payload)
	{
		ProtoInternal.EnsureBuffCache();

		var obj = Zproto.WorldNtf.Types.SyncToMeDeltaInfo.Parser.ParseFrom(payload);
		var outDict = JObject.Parse(JsonSerializer.Serialize(obj));

		var baseDelta = obj.DeltaInfo.BaseDelta;
		if (baseDelta != null)
		{
			var targetId = (baseDelta.Uuid >> 16).ToString();
			long? now = null;

			// TODO: debug switch to decide which method to parse self buff
			bool bUseProtoForSelfBuff = true;

			if (bUseProtoForSelfBuff)
			{
				var buffDicts = ProtoInternal.ProcessBuff(baseDelta, out now);
				if (buffDicts != null)
				{
					var buffEffects = (JArray)outDict["DeltaInfo"]["BaseDelta"]["BuffEffect"]["BuffEffects"];
					for (int i = 0; i < buffEffects.Count; i++)
					{
						buffEffects[i] = buffDicts[i];
					}
					outDict["DeltaInfo"]["BaseDelta"]["BuffEffect"]["BuffEffects"] = buffEffects;
				}
			}
			/*
			else
			{
			    //var targetId = baseDelta != null ? (baseDelta.Uuid >> 16).ToString() : "99999999";
			    var allResults = BuffInfoParser.BuffInfoParser.Parse(payload, ref ProtoInternal.BuffCache_Pattern);
			    if (allResults.Count > 0)
			    {
			        // if (!((JObject)outDict["DeltaInfo"]["BaseDelta"]).ContainsKey("BuffEffect"))
			        {
			            outDict["DeltaInfo"]["BaseDelta"]["BuffEffect"] = new JObject();
			            outDict["DeltaInfo"]["BaseDelta"]["BuffEffect"]["BuffEffects"] = new JArray();
			        }
			        var buffEffects = (JArray)outDict["DeltaInfo"]["BaseDelta"]["BuffEffect"]["BuffEffects"];

			        var be = new JObject();
			        be["Type"] = "BuffEventAddTo";
			        be["BuffEffectAddBuffs"] = new JArray();
			        be["BuffEffectBuffChanges"] = new JArray();
			        foreach (var res in allResults)
			        {
			            if (res == null || res.BaseId == null) continue;

			            var jobj = new JObject();
			            jobj["PatternName"] = res.PatternName;
			            jobj["TargetId"] = targetId;
			            jobj["BaseId"] = res.BaseId;
			            jobj["FireUuid"] = res.FireUuid;
			            jobj["OrigCreateTime"] = res.CreateTime;
			            jobj["CreateTime"] =  res.CreateTime;
			            jobj["Layer"] =  res.Layer;
			            jobj["Duration"] =  res.Duration;
			            if (res.TriggerTime != null)
			            {
			                jobj["ChangeCreateTime"] =  res.TriggerTime;
			                ((JArray)be["BuffEffectBuffChanges"]).Add(jobj);
			            }
			            else
			            {
			                ((JArray)be["BuffEffectAddBuffs"]).Add(jobj);
			            }

			            if (now == null)
			            {
			                now = res.TriggerTime != null ? res.TriggerTime : res.CreateTime;
			            }
			        }

			        // System.Console.WriteLine("parsed BuffEffect: {0}", be.ToString());

			        buffEffects.Add(be);
			        outDict["DeltaInfo"]["BaseDelta"]["BuffEffect"]["BuffEffects"] = buffEffects;
			    }
			}
			*/

			ProtoInternal.CleanupBuffCache_Pattern(now);
		}

		return outDict.ToString();
	}

	public static string syncNearDeltaInfo(byte[] payload)
	{
		ProtoInternal.EnsureBuffCache();

		var obj = Zproto.WorldNtf.Types.SyncNearDeltaInfo.Parser.ParseFrom(payload);
		var outDict = JObject.Parse(JsonSerializer.Serialize(obj));

		long? now = null;
		var aoiSyncDeltas = obj.DeltaInfos;
		if (aoiSyncDeltas != null)
		{
			for (int d = 0; d < aoiSyncDeltas.Count; d++)
			{
				var delta = aoiSyncDeltas[d];
				long? tmpNow = null;
				long targetUuid = delta.Uuid;

				// TODO: process buff only for teammates?
				// only ProcessBuff for monster (avoid huge memory/cpu load that can happen with players)
				// if (ProtoInternal.IsUuidMonster(targetUuid))
				{
					var buffDicts = ProtoInternal.ProcessBuff(delta, out tmpNow);
					if (buffDicts != null)
					{
						if (now == null)
							now = tmpNow;

						var buffEffects = (JArray)outDict["DeltaInfos"][d]["BuffEffect"]["BuffEffects"];
						for (int i = 0; i < buffEffects.Count; i++)
						{
							buffEffects[i] = buffDicts[i];
						}
						outDict["DeltaInfos"][d]["BuffEffect"]["BuffEffects"] = buffEffects;
					}
				}
			}
		}

		ProtoInternal.CleanupBuffCache(now);
		return outDict.ToString();
	}

	public static string syncNearEntities(byte[] payload)
	{
		var obj = Zproto.WorldNtf.Types.SyncNearEntities.Parser.ParseFrom(payload);
		return JsonSerializer.Serialize(obj);
	}

	public static string syncContainerDirtyData(byte[] payload)
	{
		var obj = Zproto.WorldNtf.Types.SyncContainerDirtyData.Parser.ParseFrom(payload);
		return JsonSerializer.Serialize(obj);
	}

	public static string syncServerTime(byte[] payload)
	{
		var obj = Zproto.WorldNtf.Types.SyncServerTime.Parser.ParseFrom(payload);
		return JsonSerializer.Serialize(obj);
	}

	public static string vec3(byte[] payload)
	{
		var obj = Zproto.Vec3.Parser.ParseFrom(payload);
		return JsonSerializer.Serialize(obj);
	}
}
