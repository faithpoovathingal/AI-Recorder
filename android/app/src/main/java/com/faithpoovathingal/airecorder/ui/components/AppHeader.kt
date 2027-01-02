package com.faithpoovathingal.airecorder.ui.components

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.faithpoovathingal.airecorder.R
import com.faithpoovathingal.airecorder.ui.theme.TextPrimary

/**
 * Shared top navigation bar following standard mobile ergonomics:
 * Back/Home action on the left, optional concise title (or compact brand mark), and optional trailing actions.
 */
@Composable
fun AppHeader(
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
    home: Boolean = false,
    title: String? = null,
    actions: @Composable RowScope.() -> Unit = {},
) {
    Row(
        modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = onBack, modifier = Modifier.size(40.dp)) {
            if (home) {
                Icon(Icons.Outlined.Home, stringResource(R.string.cd_home), tint = TextPrimary)
            } else {
                Icon(Icons.AutoMirrored.Outlined.ArrowBack, stringResource(R.string.cd_back), tint = TextPrimary)
            }
        }
        Spacer(Modifier.width(6.dp))
        if (!title.isNullOrBlank()) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleLarge,
                color = TextPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )
        } else {
            AIRecorderLogo(modifier = Modifier.height(30.dp))
            Spacer(Modifier.weight(1f))
        }
        actions()
    }
}
