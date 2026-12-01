/**
 * SimSurfingの設定情報のメインファイル
 *
 */


var simsurfing_conf = 
{
	//他システムとの連携で開く際のmainallオプションで開く特性グラフ
	"chara_graph_open_list":
	{
		"mlcc":
		{
			"mainall":[
				{charas:[{"name":"z"},{"name":"r"}], "multidraw":"true"},
				{charas:[{"name":"s11"}], "multidraw":"true","graphtype":"smith"},
				{charas:[{"name":"c_dcbias_capchange"}], "multidraw":"true"},
				{charas:[{"name":"c_acvoltage_capchange"}], "multidraw":"true"},
				{charas:[{"name":"c_temp_capchange"}], "multidraw":"true"},
				{charas:[{"name":"temp_rise"}], "multidraw":"true"}
			]
		},
		"threeterminalcap":
		{
			"mainall":[
				{charas:[{"name":"s21","params":{"subtype":"y_decibel"}}], "multidraw":"true"}
			]
		},
		"lead":
		{
			"mainall":[
				{charas:[{"name":"z"}], "multidraw":"true"},
				{charas:[{"name":"r"}], "multidraw":"true"},
				{charas:[{"name":"s11","params":{"subtype":"y_decibel"}}], "multidraw":"true"}
			]
		},
		"moldingsmdcap":
		{
			"mainall":[
				{charas:[{"name":"z"},{"name":"r"}], "multidraw":"true"},
				{charas:[{"name":"s11"}], "multidraw":"true","graphtype":"smith"},
				{charas:[{"name":"c_dcbias_capchange"}], "multidraw":"true"},
				{charas:[{"name":"c_acvoltage_capchange"}], "multidraw":"true"},
				{charas:[{"name":"c_temp_capchange"}], "multidraw":"true"},
				{charas:[{"name":"temp_rise"}], "multidraw":"true"}
			]
		},
		"polymercapacitors":
		{
			"mainall":[
				{charas:[{"name":"z"}], "multidraw":"true"},
				{charas:[{"name":"r"}], "multidraw":"true"},
				{charas:[{"name":"c_dcbias_capchange"}], "multidraw":"true"},
				{charas:[{"name":"c_temp_capchange"}], "multidraw":"true"}
			]
		},
		"rfinductor":
		{
			"mainall":[
				{charas:[{"name":"l"}], "multidraw":"true"},
				{charas:[{"name":"q"}], "multidraw":"true"}
			]
		},
		"powerinductor":
		{
			"mainall":[
				{charas:[{"name":"l"}], "multidraw":"true"},
				{charas:[{"name":"l_current" ,"params":{"tc":"20"} }], "multidraw":"true"},
				{charas:[{"name":"temp_rise_pi"}], "multidraw":"true"}
			]
		},
		"blm":
		{
			"mainall":[
				{charas:[{"name":"z"},{"name":"r"},{"name":"x"}], "multidraw":"true"}
			]
		},
		"cmcc":
		{
			"mainall":[
				{charas:[{"name":"scc21"}], "multidraw":"true"},
				{charas:[{"name":"sdd21"}], "multidraw":"true"}
			]
		},
		"others":
		{
			"mainall":[
				{charas:[{"name":"z"},{"name":"r"}], "multidraw":"true"}
			]
		}
	}
}


